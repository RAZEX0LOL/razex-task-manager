import express from "express";
import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import { access } from "node:fs/promises";
import Meeting from "../models/meetingModel.js";
import Conversation from "../models/conversationModel.js";
import Project from "../models/projectModel.js";
import User from "../models/userModel.js";
import Task from "../models/taskModel.js";
import { protectRoute } from "../middleware/authMiddleware.js";
import { canAccessProject, canManageProject, normalizeIds } from "../utils/accessControl.js";
import { mediaConfigured, mediaAvailable, meetingToken, recordingPath, startRecording, stopRecording, closeRoom } from "../utils/meetingMedia.js";
import { publishToUsers } from "../utils/realtime.js";

const router = express.Router();
router.use(protectRoute);
const fail = (status, message) => Object.assign(new Error(message), { statusCode: status });
const notify = (meeting) => publishToUsers(meeting.participants.map((item) => item.user), { type: "meeting:changed", meetingId: String(meeting._id) });
export const getMeetingAccess = async (id, userId) => {
  if (!mongoose.isValidObjectId(id)) throw fail(400, "Некорректный идентификатор встречи");
  const meeting = await Meeting.findOne({ _id: id, "participants.user": userId });
  if (!meeting || !await Conversation.exists({ _id: meeting.conversation, participants: userId })) throw fail(404, "Встреча недоступна");
  if (meeting.project) {
    const [project, user] = await Promise.all([Project.findById(meeting.project), User.findById(userId)]);
    if (!canAccessProject(project, user)) throw fail(404, "Встреча недоступна");
  }
  return meeting;
};
const host = (meeting, req) => {
  if (String(meeting.createdBy) !== req.user.userId) throw fail(403, "Действие доступно организатору");
};
const allConsent = (meeting) => meeting.participants.every((item) => item.consentAt);
const publicMeeting = async (meeting) => {
  await meeting.populate("participants.user", "name");
  await meeting.populate("project", "name");
  const data = meeting.toObject();
  delete data.processing.leaseToken;
  delete data.processing.leaseUntil;
  delete data.recording.egressId;
  return data;
};
router.get("/", asyncHandler(async (req, res) => {
  const conversations = await Conversation.distinct("_id", { participants: req.user.userId });
  const candidates = await Meeting.find({ conversation: { $in: conversations }, "participants.user": req.user.userId }).sort({ createdAt: -1 }).limit(100);
  const user = await User.findById(req.user.userId);
  const projects = await Project.find({ _id: { $in: candidates.map((item) => item.project).filter(Boolean) } });
  const allowed = new Set(projects.filter((project) => canAccessProject(project, user)).map((project) => String(project._id)));
  const visible = candidates.filter((item) => !item.project || allowed.has(String(item.project)));
  res.json({ meetings: await Promise.all(visible.map(publicMeeting)), configured: mediaConfigured(), available: await mediaAvailable() });
}));
router.post("/", asyncHandler(async (req, res) => {
  const { title, conversation: conversationId, project: projectId } = req.body;
  if (typeof title !== "string" || !title.trim() || title.length > 200 || !mongoose.isValidObjectId(conversationId)) throw fail(400, "Укажите название и беседу");
  const conversation = await Conversation.findOne({ _id: conversationId, participants: req.user.userId });
  if (!conversation) throw fail(404, "Беседа недоступна");
  const users = await User.find({ _id: { $in: conversation.participants }, isActive: true }).select("name isAdmin systemRole");
  if (projectId) {
    if (!mongoose.isValidObjectId(projectId)) throw fail(400, "Некорректный проект");
    const project = await Project.findOne({ _id: projectId, isArchived: false });
    if (!project || !users.every((user) => canAccessProject(project, user))) throw fail(403, "Все участники беседы должны иметь доступ к проекту");
  }
  const meeting = await Meeting.create({ title: title.trim(), conversation: conversation._id, project: projectId || undefined, createdBy: req.user.userId, participants: users.map((user) => ({ user: user._id })) });
  notify(meeting);
  res.status(201).json({ meeting: await publicMeeting(meeting) });
}));
router.get("/:id", asyncHandler(async (req, res) => res.json({ meeting: await publicMeeting(await getMeetingAccess(req.params.id, req.user.userId)) })));
router.post("/:id/join", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  if (meeting.status !== "live") throw fail(409, "Встреча завершена");
  if (!mediaConfigured()) throw fail(503, "Медиасервер ещё не настроен");
  if (!await mediaAvailable()) throw fail(503, "Медиасервер недоступен. Проверьте, запущен ли LiveKit");
  const user = await User.findById(req.user.userId).select("name");
  res.json({ token: await meetingToken(meeting, user), url: process.env.LIVEKIT_URL });
}));
router.post("/:id/consent", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  if (meeting.status !== "live" || meeting.recording.status !== "none") throw fail(409, "Подтверждение записи уже закрыто");
  if (req.body.agree !== true) throw fail(400, "Нужно явное согласие на запись и ИИ-анализ");
  await Meeting.updateOne({ _id: meeting._id, status: "live", "recording.status": "none", "participants.user": req.user.userId }, { $set: { "participants.$.consentAt": new Date() } });
  notify(meeting);
  res.json({ status: true });
}));
router.post("/:id/record", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  host(meeting, req);
  if (!mediaConfigured()) throw fail(503, "Медиасервер ещё не настроен");
  if (!allConsent(meeting)) throw fail(409, "Не все участники согласились на запись и анализ");
  const claimed = await Meeting.findOneAndUpdate({ _id: meeting._id, status: "live", "recording.status": "none" }, { $set: { "recording.status": "starting" } }, { new: true });
  if (!claimed) throw fail(409, "Запись уже запущена или встреча завершена");
  try {
    const info = await startRecording(meeting._id);
    await Meeting.updateOne({ _id: meeting._id }, { $set: { "recording.status": "recording", "recording.egressId": info.egressId, "recording.startedAt": new Date() } });
  } catch {
    await Meeting.updateOne({ _id: meeting._id }, { $set: { "recording.status": "failed", "recording.error": "Сервис записи Egress недоступен" } });
    throw fail(503, "Сервис записи Egress недоступен. Проверьте его запуск на сервере");
  }
  notify(meeting);
  res.json({ status: true });
}));
router.post("/:id/end", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  host(meeting, req);
  if (meeting.recording.status === "starting") throw fail(409, "Дождитесь запуска записи");
  if (meeting.recording.egressId && meeting.recording.status === "recording") {
    try { await stopRecording(meeting.recording.egressId); }
    catch { throw fail(503, "Не удалось остановить запись. Повторите завершение встречи"); }
    await Meeting.updateOne({ _id: meeting._id }, { $set: { "recording.status": "stopping" } });
  }
  if (mediaConfigured()) {
    try { await closeRoom(meeting._id); }
    catch { throw fail(503, "Не удалось закрыть комнату. Повторите завершение встречи"); }
  }
  await Meeting.updateOne({ _id: meeting._id, status: "live" }, { $set: { status: "ended", endedAt: new Date() } });
  notify(meeting);
  res.json({ status: true });
}));
router.post("/:id/process", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  host(meeting, req);
  if (meeting.status !== "ended" || !allConsent(meeting)) throw fail(409, "Завершите встречу и получите согласие всех участников");
  if (meeting.recording.status !== "ready" && !meeting.transcript) throw fail(409, "Запись ещё не готова");
  const row = await Meeting.findOneAndUpdate({ _id: meeting._id, "processing.status": { $in: ["idle", "failed"] } }, { $set: { "processing.status": "queued", "processing.error": "", "processing.requestedBy": req.user.userId } }, { new: true });
  if (!row) throw fail(409, "Обработка уже запущена или протокол готов");
  notify(meeting);
  res.json({ status: true });
}));
router.post("/:id/transcript", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  host(meeting, req);
  if (meeting.status !== "ended" || !allConsent(meeting)) throw fail(409, "Нужны завершённая встреча и согласие участников");
  if (typeof req.body.text !== "string" || !req.body.text.trim() || req.body.text.length > 100000) throw fail(400, "Допустима расшифровка до 100 000 символов");
  const changed = await Meeting.updateOne({ _id: meeting._id, "processing.status": { $in: ["idle", "failed"] } }, { $set: { transcript: req.body.text.trim() } });
  if (!changed.matchedCount) throw fail(409, "Расшифровку готового или обрабатываемого протокола менять нельзя");
  notify(meeting);
  res.json({ status: true });
}));
router.get("/:id/recording", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  if (meeting.recording.status !== "ready") throw fail(404, "Запись ещё не готова");
  const file = recordingPath(meeting._id);
  try { await access(file); } catch { throw fail(404, "Файл записи не найден"); }
  res.set("Cache-Control", "private, no-store");
  res.download(file, "meeting.mp4");
}));
router.post("/:id/tasks", asyncHandler(async (req, res) => {
  const meeting = await getMeetingAccess(req.params.id, req.user.userId);
  if (!meeting.project || meeting.processing.status !== "ready") throw fail(409, "Для задач нужен готовый протокол встречи проекта");
  const project = await Project.findById(meeting.project);
  if (!canManageProject(project, req.user)) throw fail(403, "Задачи подтверждает руководитель проекта");
  const { index, title, assignee, dueDate } = req.body;
  if (!Number.isInteger(index) || !meeting.analysis?.tasks?.[index] || typeof title !== "string" || !title.trim() || title.length > 200) throw fail(400, "Некорректная задача протокола");
  const members = normalizeIds([project.owner, project.manager, project.members]);
  if (!members.includes(assignee) || !await User.exists({ _id: assignee, isActive: true, systemRole: { $ne: "client" } })) throw fail(400, "Исполнитель недоступен проекту");
  const date = dueDate ? new Date(`${dueDate}T00:00:00Z`) : undefined;
  if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dueDate)) throw fail(400, "Некорректный срок");
  const sourceKey = `meeting:${meeting._id}:${index}`;
  let task;
  try { task = await Task.findOneAndUpdate({ sourceKey }, { $setOnInsert: { sourceKey, title: title.trim(), team: [assignee], dueDate: date, project: project._id, createdBy: req.user.userId, description: `По протоколу встречи «${meeting.title}».\n${meeting.analysis.tasks[index].source || ""}`, links: [`/meetings/${meeting._id}`] } }, { upsert: true, new: true, setDefaultsOnInsert: true }); }
  catch (error) { if (error.code !== 11000) throw error; task = await Task.findOne({ sourceKey }); }
  publishToUsers(members, { type: "task:changed", projectId: String(project._id) });
  res.json({ task });
}));
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Не удалось выполнить действие со встречей" });
});
export default router;
