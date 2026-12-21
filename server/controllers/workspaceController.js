import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import { z } from "zod/v4";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import { KnowledgeDocument, ChangeRequest, ProjectTemplate, AutomationRule, AutomationExecution, AiRun } from "../models/workspaceModel.js";
import { canAccessProject, canManageProject, isAdminUser, isClientUser, normalizeIds, toId } from "../utils/accessControl.js";
import { buildSchedule, validatePlan } from "../utils/planning.js";
import { planningVersionFilter } from "../utils/planningVersion.js";
import { importProjectPlan } from "../utils/importPlan.js";
import { analyzeWorkspace, planItemSchema } from "../utils/workspaceAI.js";
import createAuditLog from "../utils/auditLog.js";
import { publishToUsers } from "../utils/realtime.js";
import { executeProjectRules } from "../utils/automation.js";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s, "Некорректная дата");
const text = z.string().trim().min(1).max(200);
const fail = (res, status, message) => { res.status(status); throw new Error(message); };
const parse = (res, schema, body) => { const result = schema.safeParse(body); if (!result.success) fail(res, 400, result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")); return result.data; };
const members = (project) => normalizeIds([project.owner, project.manager, project.members]);
const people = (project) => normalizeIds([members(project), project.clients]);
const notify = (project) => publishToUsers(people(project), { type: "task:changed", projectId: toId(project._id) });
const audit = (req, action, message, metadata) => createAuditLog({ action, actor: req.user.userId, entity: req.project._id, entityType: "project", project: req.project._id, message, metadata });

export const workspaceAccess = asyncHandler(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, "Некорректный проект");
  const project = await Project.findById(req.params.id);
  if (!project || !canAccessProject(project, req.user)) return fail(res, 404, "Проект недоступен");
  req.project = project;
  req.aiProject = project._id;
  req.manage = canManageProject(project, req.user) && !isClientUser(req.user);
  next();
});
export const requireWorkspaceManager = (req, res, next) => {
  if (!req.manage) return res.status(403).json({ message: "Требуются права руководителя проекта" });
  if (req.project.isArchived) return res.status(409).json({ message: "Проект в архиве" });
  next();
};
const visibleDocs = (req) => ({ project: req.project._id, archived: false, ...(isClientUser(req.user) ? { visibility: "project" } : {}) });

const loadPlan = async (project) => {
  const tasks = await Task.find({ project: project._id, isTrashed: false }).select("title description team dueDate stage estimateHours spentHours updatedAt clientReview").lean();
  if (tasks.length > 1000) throw new Error("Планировщик поддерживает до 1000 задач проекта");
  const users = await User.find({ _id: { $in: members(project) }, systemRole: { $ne: "client" } }).select("name isActive weeklyCapacityHours workDays timeOff").lean();
  const externalTasks = await Task.find({ project: { $ne: project._id }, team: { $in: users.map((user) => user._id) }, stage: { $ne: "completed" }, isTrashed: false }).select("team estimateHours spentHours").lean();
  const ids = new Set(tasks.map((task) => toId(task._id)));
  const stale = (project.plan || []).some((entry) => !ids.has(toId(entry.task)) || entry.dependencies.some((dep) => !ids.has(toId(dep))));
  // Удалённые зависимости не превращаются в разрешение продолжить работу.
  const entries = (project.plan || []).filter((entry) => ids.has(toId(entry.task))).map((entry) => ({ ...entry.toObject(), dependencies: entry.dependencies.filter((dep) => ids.has(toId(dep))) }));
  return { tasks, users, externalTasks, entries, stale };
};

export const getWorkspace = asyncHandler(async (req, res) => {
  const { tasks, users, externalTasks, entries, stale } = await loadPlan(req.project);
  const documents = await KnowledgeDocument.find(visibleDocs(req)).select("title visibility allowAI version updatedAt").sort({ updatedAt: -1 }).limit(200);
  const changes = await ChangeRequest.find({ project: req.project._id }).sort({ createdAt: -1 }).limit(200);
  const templates = await ProjectTemplate.find({ project: req.project._id }).sort({ updatedAt: -1 }).limit(100);
  const rules = req.manage ? await AutomationRule.find({ project: req.project._id }) : [];
  const executions = req.manage ? await AutomationExecution.find({ project: req.project._id }).sort({ createdAt: -1 }).limit(30) : [];
  res.json({ project: { _id: req.project._id, name: req.project.name }, manage: req.manage, canDecide: normalizeIds(req.project.clients).length ? normalizeIds(req.project.clients).includes(req.user.userId) : req.manage, client: isClientUser(req.user), planningVersion: req.project.planningVersion, entries, tasks, users: isClientUser(req.user) ? [] : users, documents, changes, templates: req.manage ? templates : [], rules, executions, aiSettings: req.manage ? req.project.aiSettings : undefined, stalePlan: stale, schedule: buildSchedule({ tasks, users, externalTasks, entries }) });
});

export const savePlan = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ version: z.number().int().min(0), entries: z.array(z.object({ task: id, dependencies: z.array(id).max(100), earliestStart: date.nullish(), criteria: z.string().max(5000).default("") })).max(1000) }), req.body);
  const tasks = await Task.find({ project: req.project._id, isTrashed: false }).select("_id");
  try { validatePlan(body.entries, tasks); } catch (error) { return fail(res, 400, error.message); }
  const updated = await Project.findOneAndUpdate({ _id: req.project._id, ...planningVersionFilter(body.version) }, { $set: { plan: body.entries }, $inc: { planningVersion: 1 } }, { new: true });
  if (!updated) return fail(res, 409, "План изменён другим пользователем. Обновите страницу.");
  await audit(req, "project.plan.updated", "Обновлены зависимости и критерии приёмки"); notify(req.project);
  res.json({ message: "План сохранён", version: updated.planningVersion });
});

export const simulate = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ startDate: date, absence: z.object({ userId: id, start: date, end: date }).optional() }), req.body);
  if (body.absence && (body.absence.end < body.absence.start || !members(req.project).includes(body.absence.userId))) return fail(res, 400, "Некорректный период или сотрудник");
  const data = await loadPlan(req.project);
  if (data.stale) return fail(res, 409, "Обновите план: есть удалённые задачи или зависимости");
  const baseline = buildSchedule({ ...data, startDate: body.startDate });
  const scenario = buildSchedule({ ...data, ...body });
  res.json({ baseline, scenario, changes: scenario.rows.filter((row) => row.end !== baseline.rows.find((base) => base.id === row.id)?.end).map((row) => ({ id: row.id, title: row.title, before: baseline.rows.find((base) => base.id === row.id)?.end, after: row.end })) });
});

export const saveAvailability = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ userId: id, weeklyCapacityHours: z.number().min(1).max(80), workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7), timeOff: z.array(z.object({ start: date, end: date })).max(50) }), req.body);
  if (!members(req.project).includes(body.userId)) return fail(res, 403, "Сотрудник не входит в проект");
  if (!isAdminUser(req.user) && body.userId !== req.user.userId) return fail(res, 403, "Общую доступность сотрудника изменяет администратор или сам сотрудник");
  if (body.timeOff.some((range) => range.end < range.start) || new Set(body.workDays).size !== body.workDays.length) return fail(res, 400, "Некорректный календарь");
  await User.updateOne({ _id: body.userId }, { $set: { weeklyCapacityHours: body.weeklyCapacityHours, workDays: body.workDays, timeOff: body.timeOff } });
  await audit(req, "project.availability.updated", "Обновлена рабочая доступность сотрудника", { userId: body.userId }); notify(req.project);
  res.json({ message: "Доступность сохранена" });
});

export const getDocument = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findOne({ ...visibleDocs(req), _id: req.params.documentId });
  if (!doc) return fail(res, 404, "Документ недоступен");
  const result = doc.toObject();
  // Предыдущая редакция могла быть внутренней, поэтому историю видит только руководитель.
  if (!req.manage) delete result.revisions;
  res.json(result);
});
export const saveDocument = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ _id: id.optional(), version: z.number().int().optional(), title: text, content: z.string().trim().min(1).max(50000), visibility: z.enum(["team", "project"]), allowAI: z.boolean(), archived: z.boolean().optional() }), req.body);
  let doc;
  if (body._id) {
    const old = await KnowledgeDocument.findOne({ _id: body._id, project: req.project._id });
    if (!old) return fail(res, 404, "Документ недоступен");
    doc = await KnowledgeDocument.findOneAndUpdate({ _id: old._id, version: body.version }, { $set: { title: body.title, content: body.content, visibility: body.visibility, allowAI: body.allowAI, archived: body.archived ?? false, updatedBy: req.user.userId }, $inc: { version: 1 }, $push: { revisions: { $each: [{ title: old.title, content: old.content, version: old.version, actor: old.updatedBy, date: old.updatedAt }], $slice: -20 } } }, { new: true });
    if (!doc) return fail(res, 409, "Документ изменён. Загрузите актуальную версию.");
  } else doc = await KnowledgeDocument.create({ ...body, project: req.project._id, createdBy: req.user.userId, updatedBy: req.user.userId });
  await audit(req, "project.document.saved", "Сохранена редакция документа", { documentId: doc._id, version: doc.version }); notify(req.project);
  res.json({ message: "Документ сохранён", document: doc });
});

export const createChange = asyncHandler(async (req, res) => {
  if (req.project.isArchived) return fail(res, 409, "Проект в архиве");
  const body = parse(res, z.object({ title: text, description: z.string().trim().min(1).max(10000) }), req.body);
  const change = await ChangeRequest.create({ ...body, project: req.project._id, createdBy: req.user.userId });
  await audit(req, "project.change.proposed", "Предложено изменение проекта", { changeId: change._id }); notify(req.project);
  res.status(201).json(change);
});
export const updateChange = asyncHandler(async (req, res) => {
  if (req.project.isArchived) return fail(res, 409, "Проект в архиве");
  const body = parse(res, z.object({ action: z.enum(["assess", "approve", "reject", "implement"]), version: z.number().int().min(1), note: z.string().trim().max(5000).default(""), hours: z.number().min(0).max(1000).optional(), budgetDelta: z.number().min(0).max(1e9).optional(), daysDelta: z.number().int().min(0).max(365).optional(), assignee: id.optional() }), req.body);
  const change = await ChangeRequest.findOne({ _id: req.params.changeId, project: req.project._id });
  if (!change) return fail(res, 404, "Запрос не найден");
  if (change.version !== body.version) return fail(res, 409, "Запрос уже изменён");
  let update;
  if (body.action === "assess") {
    if (!req.manage) return fail(res, 403, "Оценку выполняет руководитель проекта");
    if (!["proposed", "assessed"].includes(change.status) || body.hours === undefined || body.budgetDelta === undefined || body.daysDelta === undefined || !body.note) return fail(res, 400, "Укажите оценку и обоснование для открытого запроса");
    update = { status: "assessed", assessedBy: req.user.userId, assessment: { note: body.note, hours: body.hours, budgetDelta: body.budgetDelta, daysDelta: body.daysDelta } };
  } else if (["approve", "reject"].includes(body.action)) {
    const clients = normalizeIds(req.project.clients);
    const decisionAllowed = clients.length ? clients.includes(req.user.userId) : req.manage;
    if (!decisionAllowed) return fail(res, 403, "Решение принимает заказчик проекта");
    if (change.status !== "assessed") return fail(res, 409, "Сначала требуется оценка руководителя");
    update = { status: body.action === "approve" ? "approved" : "rejected", decisionNote: body.note, decidedBy: req.user.userId };
  } else {
    if (!req.manage || change.status !== "approved") return fail(res, 403, "В работу передаётся только согласованное изменение");
    const assignee = await User.findOne({ _id: body.assignee, isActive: true, systemRole: { $ne: "client" } });
    if (!assignee || !members(req.project).includes(toId(assignee._id))) return fail(res, 400, "Выберите активного участника проекта");
    const sourceKey = `change:${change._id}`;
    const task = await Task.findOneAndUpdate({ sourceKey }, { $setOnInsert: { title: change.title, description: `${change.description}\n\nСогласованное изменение: ${change.assessment.note}`, project: req.project._id, createdBy: req.user.userId, team: [assignee._id], estimateHours: change.assessment.hours, sourceKey } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    update = { status: "implemented", task: task._id };
  }
  const updated = await ChangeRequest.findOneAndUpdate({ _id: change._id, version: body.version }, { $set: update, $inc: { version: 1 } }, { new: true });
  if (!updated) return fail(res, 409, "Запрос уже изменён");
  await audit(req, `project.change.${body.action}`, "Изменён статус запроса заказчика", { changeId: change._id, status: updated.status }); notify(req.project);
  res.json(updated);
});

export const saveTemplate = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ name: text, items: z.array(planItemSchema.omit({ dependencies: true })).min(1).max(30) }), req.body);
  const template = await ProjectTemplate.create({ ...body, project: req.project._id, createdBy: req.user.userId });
  await audit(req, "project.template.created", "Сохранён шаблон работ");
  res.status(201).json(template);
});
export const importPlan = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ requestId: z.string().uuid(), assignee: id, items: z.array(planItemSchema).min(1).max(30), version: z.number().int().min(0) }), req.body);
  if (body.items.some((entry, index) => new Set(entry.dependencies).size !== entry.dependencies.length || entry.dependencies.some((dep) => dep >= index))) return fail(res, 400, "Зависимости должны указывать на предыдущие пункты без повторов");
  let result;
  try { result = await importProjectPlan({ project: req.project, actor: req.user.userId, body }); }
  catch (error) { return fail(res, error.status || 500, error.message); }
  if (!result.replayed) await audit(req, "project.plan.imported", "Подтверждён и создан план работ", { taskIds: result.tasks.map((task) => task._id) });
  notify(req.project);
  res.json({ message: result.replayed ? "Импорт уже выполнен" : `Создано задач: ${result.tasks.length}`, ...result });
});

export const analyze = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ operation: z.enum(["plan", "quality", "answer", "minutes", "acceptance"]), input: z.string().trim().min(1).max(30000), taskId: id.optional(), conversationId: id.optional() }), req.body);
  if (["plan", "minutes"].includes(body.operation) && !req.manage) return fail(res, 403, "Требуются права руководителя проекта");
  let criteria = "";
  let sources = [];
  if (body.taskId) {
    const task = await Task.findOne({ _id: body.taskId, project: req.project._id, isTrashed: false }).select("title description clientReview");
    if (!task) return fail(res, 404, "Задача недоступна");
    criteria = req.project.plan.find((entry) => toId(entry.task) === body.taskId)?.criteria || "";
    sources = [{ id: `task:${task._id}`, title: task.title, text: `${task.description || ""}\n${task.clientReview?.note || ""}`, url: `/task/${task._id}` }];
  }
  if (body.operation === "acceptance" && !body.taskId) return fail(res, 400, "Выберите задачу");
  if (body.operation === "answer") {
    const docs = await KnowledgeDocument.find({ ...visibleDocs(req), allowAI: true }).select("title content").limit(200).lean();
    const tasks = await Task.find({ project: req.project._id, isTrashed: false }).select("title description stage dueDate").limit(1000).lean();
    const terms = body.input.toLocaleLowerCase("ru").match(/[\p{L}\p{N}]{3,}/gu) || [];
    sources = [...docs.map((doc) => ({ id: `doc:${doc._id}`, title: doc.title, text: doc.content, url: `/projects/${req.project._id}/workspace?tab=knowledge&document=${doc._id}` })), ...tasks.map((task) => ({ id: `task:${task._id}`, title: task.title, text: `${task.title}\n${task.description || ""}\nСтатус: ${task.stage}; срок: ${task.dueDate ? task.dueDate.toISOString().slice(0,10) : "не указан"}`, url: `/task/${task._id}` }))]
      .map((source) => ({ ...source, score: terms.reduce((sum, term) => sum + Number(`${source.title} ${source.text}`.toLocaleLowerCase("ru").includes(term)), 0) }))
      .filter((source) => source.score > 0).sort((a, b) => b.score - a.score).slice(0, 8).map((source) => ({ ...source, text: source.text.slice(0, 3500) }));
  }
  if (body.operation === "minutes") {
    if (!body.conversationId) return fail(res, 400, "Выберите беседу");
    const conversation = await Conversation.findOne({ _id: body.conversationId, participants: req.user.userId });
    if (!conversation || normalizeIds(conversation.participants).some((person) => !people(req.project).includes(person))) return fail(res, 404, "Беседа недоступна в этом проекте");
    const messages = await Message.find({ conversation: conversation._id }).sort({ createdAt: -1 }).limit(50).select("text createdAt").lean();
    sources = messages.reverse().filter((message) => message.text).map((message) => ({ id: `message:${message._id}`, title: new Date(message.createdAt).toLocaleString("ru-RU"), text: message.text.slice(0, 1200), url: `/messages?conversation=${conversation._id}&message=${message._id}` }));
  }
  res.json(await analyzeWorkspace({ project: req.project, actor: req.user.userId, operation: body.operation, input: body.input, sources, criteria }));
});

export const getAIUsage = asyncHandler(async (req, res) => {
  const runs = await AiRun.find({ project: req.project._id }).select("actor operation status model inputTokens outputTokens estimatedCost latencyMs feedback createdAt").sort({ createdAt: -1 }).limit(100);
  res.json({ runs, settings: req.project.aiSettings, pricingConfigured: Boolean(process.env.AI_INPUT_USD_PER_MILLION && process.env.AI_OUTPUT_USD_PER_MILLION) });
});
export const saveAISettings = asyncHandler(async (req, res) => {
  const settings = parse(res, z.object({ enabled: z.boolean(), dailyLimit: z.number().int().min(0).max(200) }), req.body);
  await Project.updateOne({ _id: req.project._id }, { $set: { aiSettings: settings } });
  await audit(req, "project.ai.settings", "Изменены настройки AI", settings);
  res.json({ message: "Настройки AI сохранены" });
});
export const aiFeedback = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ feedback: z.enum(["accepted", "rejected"]) }), req.body);
  const run = await AiRun.findOneAndUpdate({ _id: req.params.runId, project: req.project._id, actor: req.user.userId }, { $set: body });
  if (!run) return fail(res, 404, "Анализ недоступен");
  res.json({ message: "Оценка сохранена" });
});
export const saveRule = asyncHandler(async (req, res) => {
  const body = parse(res, z.object({ _id: id.optional(), name: text, kind: z.enum(["overdue", "blocked", "recurring"]), enabled: z.boolean(), intervalDays: z.number().int().min(1).max(365), nextRunAt: date, taskTitle: z.string().max(200).default(""), estimateHours: z.number().min(0).max(1000), assignee: id.optional() }), req.body);
  if (body.kind === "recurring") {
    const user = await User.findOne({ _id: body.assignee, isActive: true, systemRole: { $ne: "client" } });
    if (!user || !members(req.project).includes(body.assignee) || !body.taskTitle.trim()) return fail(res, 400, "Укажите задачу и активного исполнителя проекта");
  }
  const rule = body._id ? await AutomationRule.findOneAndUpdate({ _id: body._id, project: req.project._id }, { $set: body }, { new: true }) : await AutomationRule.create({ ...body, project: req.project._id, createdBy: req.user.userId });
  if (!rule) return fail(res, 404, "Правило не найдено");
  await audit(req, "project.automation.saved", "Сохранено правило автоматизации");
  res.json({ message: "Правило сохранено", rule });
});
export const runRules = asyncHandler(async (req, res) => res.json(await executeProjectRules(req.project)));
