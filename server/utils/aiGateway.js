import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import Project from "../models/projectModel.js";
import User from "../models/userModel.js";
import { canAccessProject } from "./accessControl.js";
import { AiBudget, AiRun } from "../models/workspaceModel.js";

export const aiContext = new AsyncLocalStorage();
export const redactSecrets = (text) => String(text)
  .replace(/("(?:password|api[_-]?key|secret|token)"\s*:\s*")([^"\\]|\\.)*(")/gi, "$1[SECRET]$3")
  .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, "[SECRET]")
  .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [SECRET]")
  .replace(/((?:password|api[_-]?key|secret|token)\s*[:=]\s*)[^\s,;"}]+/gi, "$1[SECRET]")
  .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]");

const reserve = async (key, limit) => {
  try { await AiBudget.updateOne({ key }, { $setOnInsert: { used: 0, expiresAt: new Date(Date.now() + 2 * 86400000) } }, { upsert: true }); }
  catch (error) { if (error.code !== 11000) throw error; }
  const budget = await AiBudget.findOneAndUpdate({ key, used: { $lt: limit } }, { $inc: { used: 1 } }, { new: true });
  if (!budget) throw new Error("Дневной лимит AI исчерпан");
};

export const guardedCompletion = async (client, params, explicit = {}) => {
  const req = aiContext.getStore();
  const actor = explicit.actor || req?.user?.userId;
  const projectId = explicit.project || req?.aiProject || req?.body?.project || (req?.originalUrl?.includes("/project/") ? req.params.id : undefined);
  if (!actor) throw new Error("Для AI требуется пользовательский контекст");
  let project;
  if (projectId) {
    project = await Project.findById(projectId).select("aiSettings owner manager members clients");
    const user = await User.findById(actor).select("isActive isAdmin systemRole");
    if (!user?.isActive || !canAccessProject(project, user)) throw new Error("Проект недоступен для AI-анализа");
    if (!project?.aiSettings?.enabled) throw new Error("Внешний AI отключён в настройках проекта");
  } else if (process.env.AI_GLOBAL_ENABLED !== "true") {
    throw new Error("Внешний анализ без выбранного проекта отключён");
  }
  const payload = { ...params, store: false, messages: params.messages.map((message) => ({ ...message, content: redactSecrets(message.content) })) };
  const operation = explicit.operation || req?.originalUrl?.split("?")[0] || "analysis";
  const hash = createHash("sha256").update(JSON.stringify({ payload, operation, endpoint: explicit.endpoint || process.env.AI_BASE_URL || process.env.OPENAI_BASE_URL || "default" })).digest("hex");
  const cache = await AiRun.findOne({ actor, project: project?._id ?? null, hash, status: "success", createdAt: { $gt: new Date(Date.now() - 15 * 60000) } }).sort({ createdAt: -1 });
  if (cache?.result) return { ...cache.result, gateway: { runId: cache._id, cached: true } };
  const today = new Date().toISOString().slice(0, 10);
  await reserve(`global:${today}`, Math.max(0, Number(process.env.AI_DAILY_REQUEST_LIMIT ?? 200)));
  if (project) await reserve(`project:${project._id}:${today}`, project.aiSettings.dailyLimit ?? 20);
  const started = Date.now();
  const log = await AiRun.create({ actor, ...(project ? { project: project._id } : {}), operation, hash, model: params.model, status: "running" });
  try {
    const response = await client.chat.completions.create(payload);
    const inputTokens = response.usage?.prompt_tokens || 0;
    const outputTokens = response.usage?.completion_tokens || 0;
    const inputRate = process.env.AI_INPUT_USD_PER_MILLION?.trim() ? Number(process.env.AI_INPUT_USD_PER_MILLION) : NaN;
    const outputRate = process.env.AI_OUTPUT_USD_PER_MILLION?.trim() ? Number(process.env.AI_OUTPUT_USD_PER_MILLION) : NaN;
    const estimatedCost = Number.isFinite(inputRate) && Number.isFinite(outputRate) ? (inputTokens * inputRate + outputTokens * outputRate) / 1e6 : undefined;
    await AiRun.updateOne({ _id: log._id }, { $set: { status: "success", result: response, inputTokens, outputTokens, estimatedCost, latencyMs: Date.now() - started } });
    return { ...response, gateway: { runId: log._id, cached: false } };
  } catch (error) {
    await AiRun.updateOne({ _id: log._id }, { $set: { status: "failed", latencyMs: Date.now() - started } });
    throw error;
  }
};
