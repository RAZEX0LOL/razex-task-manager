import { createHash } from "node:crypto";
import mongoose from "mongoose";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import { PlanImport } from "../models/workspaceModel.js";
import { normalizeIds, toId } from "./accessControl.js";
import { planningVersionFilter } from "./planningVersion.js";

const conflict = (message) => { throw Object.assign(new Error(message), { status: 409 }); };

export const importProjectPlan = async ({ project, actor, body }) => {
  const { requestId, items, assignee, version } = body;
  const hash = createHash("sha256").update(JSON.stringify({ items, assignee })).digest("hex");
  const validateAssignee = async () => {
    const user = await User.findOne({ _id: assignee, isActive: true, systemRole: { $ne: "client" } });
    if (!user || !normalizeIds([project.owner, project.manager, project.members]).includes(assignee)) {
      throw Object.assign(new Error("Выберите активного участника проекта"), { status: 400 });
    }
  };
  let record = await PlanImport.findOne({ project: project._id, requestId });
  if (!record) {
    if (project.planningVersion !== version) conflict("План изменился, обновите страницу");
    await validateAssignee();
    try {
      record = await PlanImport.create({ project: project._id, requestId, actor, hash, taskIds: items.map(() => new mongoose.Types.ObjectId()) });
    } catch (error) {
      if (error.code !== 11000) throw error;
      record = await PlanImport.findOne({ project: project._id, requestId });
    }
  }
  if (record.hash !== hash || toId(record.actor) !== toId(actor)) conflict("Этот запрос импорта уже использован с другими данными");
  const readTasks = () => Task.find({ _id: { $in: record.taskIds }, project: project._id });
  const applied = () => Project.exists({ _id: project._id, appliedPlanImports: requestId });
  if (await applied()) return { tasks: await readTasks(), replayed: true };
  if (project.planningVersion !== version) conflict("План изменился, обновите страницу и повторите импорт");
  await validateAssignee();
  // Идентификаторы записаны до создания задач: повтор восстанавливает частичный импорт.
  for (const [index, item] of items.entries()) {
    const sourceKey = `plan:${project._id}:${requestId}:${index}`;
    await Task.updateOne({ _id: record.taskIds[index] }, { $setOnInsert: {
      sourceKey, title: item.title, description: item.description, estimateHours: item.estimateHours,
      project: project._id, team: [assignee], createdBy: actor,
    } }, { upsert: true, setDefaultsOnInsert: true });
  }
  const entries = items.map((item, index) => ({ task: record.taskIds[index], dependencies: item.dependencies.map((dep) => record.taskIds[dep]), criteria: item.criteria }));
  // План и маркер подтверждения меняются одной операцией даже на standalone MongoDB.
  const result = await Project.updateOne({ _id: project._id, isArchived: false, ...planningVersionFilter(version), appliedPlanImports: { $ne: requestId } }, {
    $push: { plan: { $each: entries }, appliedPlanImports: requestId }, $inc: { planningVersion: 1 },
  });
  if (!result.modifiedCount && !await applied()) conflict("План изменился параллельно. Обновите страницу и повторите импорт: созданные задачи будут использованы повторно.");
  return { tasks: await readTasks(), replayed: !result.modifiedCount };
};
