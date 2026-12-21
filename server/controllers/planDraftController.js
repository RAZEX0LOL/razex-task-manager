import asyncHandler from "express-async-handler";
import { z } from "zod/v4";
import { PlanDraft, PlanImport } from "../models/workspaceModel.js";
import { planItemSchema } from "../utils/workspaceAI.js";

export const listPlanDrafts = asyncHandler(async (req, res) => {
  const drafts = await PlanDraft.find({ project: req.project._id, actor: req.user.userId,
    requestId: { $nin: req.project.appliedPlanImports || [] },
  }).sort({ updatedAt: -1 }).limit(50);
  res.json({ drafts });
});

export const savePlanDraft = asyncHandler(async (req, res) => {
  const parsed = z.object({
    requestId: z.string().uuid(), version: z.number().int().min(0),
    assignee: z.union([z.literal(""), z.string().regex(/^[a-f0-9]{24}$/i)]),
    items: z.array(planItemSchema.extend({ selected: z.boolean() })).min(1).max(30),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Некорректный черновик" });
  const { requestId, version, ...content } = parsed.data;
  if (content.items.some((item, i) => item.dependencies.some((dep) => dep >= i) || new Set(item.dependencies).size !== item.dependencies.length)) {
    return res.status(400).json({ message: "Некорректные зависимости черновика" });
  }
  const filter = { project: req.project._id, actor: req.user.userId, requestId };
  const existing = await PlanDraft.findOne(filter);
  const imported = await PlanImport.exists({ project: req.project._id, requestId });
  if (imported && (!existing || JSON.stringify({ assignee: existing.assignee, items: existing.items }) !== JSON.stringify(content))) {
    return res.status(409).json({ message: "Импорт уже начат. Восстановите сохранённый черновик и повторите без изменения состава задач." });
  }
  let draft;
  if (version === 0) {
    try { draft = await PlanDraft.create({ ...filter, ...content }); }
    catch (error) {
      if (error.code !== 11000) throw error;
      return res.status(409).json({ message: "Черновик уже сохранён. Откройте его из списка." });
    }
  } else {
    draft = await PlanDraft.findOneAndUpdate({ ...filter, version }, { $set: content, $inc: { version: 1 } }, { new: true });
    if (!draft) return res.status(409).json({ message: "Черновик изменён в другой вкладке. Откройте актуальную версию из списка." });
  }
  res.json({ draft, message: "Черновик сохранён" });
});
