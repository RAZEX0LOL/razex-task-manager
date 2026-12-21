import { randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { materializeProtocol, protocolFormat, protocolMessages, transcriptFragments } from "./meetingProtocol.js";
import Meeting from "../models/meetingModel.js";
import User from "../models/userModel.js";
import Project from "../models/projectModel.js";
import { normalizeIds } from "./accessControl.js";
import { recordingPath, recordingState } from "./meetingMedia.js";
import { getMeetingAccess } from "../routes/meetingRoute.js";
import { getOpenAIClient, getOpenAIModel } from "./openaiClient.js";
import { redactSecrets } from "./aiGateway.js";
import { publishToUsers } from "./realtime.js";

const transcribe = async (meeting) => {
  if (!process.env.STT_API_URL) throw new Error("Не настроен локальный сервис распознавания речи (STT_API_URL)");
  const file = recordingPath(meeting._id);
  const details = await stat(file);
  if (details.size > 64 * 1024 * 1024) throw new Error("Запись больше 64 МБ: импортируйте расшифровку или настройте обработку больших записей");
  const body = new FormData();
  body.append("file", new Blob([await readFile(file)], { type: "audio/mp4" }), "meeting.mp4");
  body.append("model", process.env.STT_MODEL || "whisper-1");
  body.append("response_format", "json");
  const response = await fetch(process.env.STT_API_URL, { method: "POST", body, signal: AbortSignal.timeout(120000), headers: process.env.STT_API_KEY ? { Authorization: `Bearer ${process.env.STT_API_KEY}` } : {} });
  if (!response.ok) throw new Error(`Сервис распознавания речи вернул HTTP ${response.status}`);
  const result = await response.json();
  if (typeof result.text !== "string" || !result.text.trim() || result.text.length > 100000) throw new Error("Некорректная или слишком большая расшифровка");
  return result.text.trim();
};
const signal = (meeting) => publishToUsers(meeting.participants.map((item) => item.user), { type: "meeting:changed", meetingId: String(meeting._id) });
export const processMeeting = async (meeting, token) => {
  const fence = { _id: meeting._id, "processing.leaseToken": token };
  try {
    await getMeetingAccess(meeting._id, meeting.processing.requestedBy);
    const actor = await User.findOne({ _id: meeting.processing.requestedBy, isActive: true });
    if (!actor || !meeting.participants.every((item) => item.consentAt)) throw new Error("Участник или согласие на анализ больше недоступны");
    const dedicated = process.env.MEETING_AI_BASE_URL;
    const client = getOpenAIClient(dedicated ? { baseURL: dedicated, apiKey: process.env.MEETING_AI_API_KEY } : undefined);
    if (!client) throw new Error("Не настроена модель анализа: подключите локальный или внешний ИИ");
    const transcript = meeting.transcript || await transcribe(meeting);
    await Meeting.updateOne(fence, { $set: { transcript, "processing.status": "analyzing" } });
    signal(meeting);
    const fragments = transcriptFragments(redactSecrets(transcript));
    const response = await client.chat.completions.create({
      model: dedicated ? process.env.MEETING_AI_MODEL : getOpenAIModel(),
      response_format: dedicated ? protocolFormat : { type: "json_object" },
      max_completion_tokens: 3000, messages: protocolMessages(fragments),
    }, { actor: String(actor._id), project: meeting.project, operation: "meeting:protocol" });
    const project = meeting.project ? await Project.findById(meeting.project).select("owner manager members").lean() : null;
    const eligibleIds = meeting.project ? normalizeIds([project?.owner, project?.manager, project?.members]) : meeting.participants.map((p) => p.user);
    const eligible = await User.find({ _id: { $in: eligibleIds }, isActive: true, systemRole: { $ne: "client" } }).select("name").lean();
    const analysis = materializeProtocol(JSON.parse(response.choices[0]?.message?.content || "{}"), fragments, eligible.map((user) => user.name));
    await Meeting.updateOne(fence, { $set: { analysis, "processing.status": "ready", "processing.error": "" }, $unset: { "processing.leaseToken": 1, "processing.leaseUntil": 1 } });
  } catch (error) {
    const safeErrors = /^(Не настроен|Не настроена|Запись больше|Сервис распознавания|Некорректная|Протокол содержит|Участник или|Внешний|Дневной лимит)/;
    const message = safeErrors.test(error.message) ? error.message : "Не удалось обработать встречу. Проверьте сервисы распознавания и анализа и повторите обработку";
    await Meeting.updateOne(fence, { $set: { "processing.status": "failed", "processing.error": message }, $unset: { "processing.leaseToken": 1, "processing.leaseUntil": 1 } });
  }
  signal(meeting);
};
export const resolveRecording = async (meeting, { state = recordingState, fileStat = stat, now = Date.now() } = {}) => {
  try {
    const result = await state(meeting.recording.egressId);
    if (result === "failed") return "failed";
    if (result === "ready" && (await fileStat(recordingPath(meeting._id))).size > 0) return "ready";
  } catch { /* Egress может завершиться раньше, чем файл появится в общем каталоге. */ }
  return now - new Date(meeting.endedAt).getTime() >= 5 * 60000 ? "failed" : "waiting";
};
export const runMeetingJobs = async () => {
  for (const meeting of await Meeting.find({ status: "ended", "recording.status": "stopping" }).limit(20)) {
    const state = await resolveRecording(meeting);
    if (state === "waiting") continue;
    const pending = state === "ready" && meeting.processing.status === "idle" && !meeting.transcript;
    await Meeting.updateOne({ _id: meeting._id, "recording.status": "stopping", "processing.status": meeting.processing.status, transcript: meeting.transcript ?? null }, { $set: {
      "recording.status": state, ...(pending ? { "processing.status": "queued", "processing.requestedBy": meeting.createdBy } : {}),
      ...(state === "failed" ? { "recording.error": "Не удалось сохранить запись. Проверьте Egress и общий каталог записей" } : {}),
    } });
    signal(meeting);
  }
  const token = randomUUID();
  const meeting = await Meeting.findOneAndUpdate({ $or: [{ "processing.status": "queued" }, { "processing.status": { $in: ["transcribing", "analyzing"] }, "processing.leaseUntil": { $lt: new Date() } }] }, { $set: { "processing.status": "transcribing", "processing.leaseToken": token, "processing.leaseUntil": new Date(Date.now() + 10 * 60000) } }, { new: true, sort: { createdAt: 1 } });
  if (meeting) await processMeeting(meeting, token);
};
export const startMeetingWorker = () => {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await runMeetingJobs(); } catch { console.error("Meeting worker failed; retrying on next tick"); }
    finally { running = false; }
  }, 5000);
  timer.unref();
  return timer;
};
