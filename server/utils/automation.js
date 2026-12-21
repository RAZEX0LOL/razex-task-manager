import Project from "../models/projectModel.js";
import { randomUUID } from "node:crypto";
import { sendGovernanceReminders } from "./governanceReminders.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import Notice from "../models/notis.js";
import { AutomationRule, AutomationExecution } from "../models/workspaceModel.js";
import { normalizeIds, toId } from "./accessControl.js";
import { publishToUsers } from "./realtime.js";

export const executeProjectRules = async (project, now = new Date()) => {
  if (project.isArchived) return { processed: 0 };
  const rules = await AutomationRule.find({ project: project._id, enabled: true, nextRunAt: { $lte: now } }).limit(100);
  let processed = 0;
  for (const rule of rules) {
    const key = `${rule._id}:${rule.nextRunAt.toISOString()}`;
    const leaseToken = randomUUID();
    let execution;
    try {
      execution = await AutomationExecution.create({ key, project: project._id, rule: rule._id, leaseToken, leaseUntil: new Date(now.getTime() + 120000) });
    } catch (error) {
      if (error.code !== 11000) throw error;
      execution = await AutomationExecution.findOneAndUpdate({ key, $or: [{ status: "failed" }, { status: "running", leaseUntil: { $lt: now } }] }, { $set: { status: "running", leaseToken, leaseUntil: new Date(now.getTime() + 120000) } }, { new: true });
      if (!execution) {
        // Если процесс завершился после записи результата, но до сдвига расписания.
        if (await AutomationExecution.exists({ key, status: "done" })) await advance(rule, now);
        continue;
      }
    }
    try {
      let message;
      const memberIds = normalizeIds([project.owner, project.manager, project.members]);
      const owner = await User.findOne({ _id: rule.createdBy, isActive: true });
      if (!owner || (!owner.isAdmin && owner.systemRole !== "admin" && !normalizeIds([project.owner, project.manager]).includes(toId(owner._id)))) throw new Error("Создатель правила больше не управляет проектом");
      if (rule.kind === "recurring") {
        const assignee = await User.findOne({ _id: rule.assignee, isActive: true, systemRole: { $ne: "client" } });
        if (!assignee || !memberIds.includes(toId(assignee._id))) throw new Error("Исполнитель больше не доступен проекту");
        const sourceKey = `recurring:${key}`;
        await Task.findOneAndUpdate({ sourceKey }, { $setOnInsert: { sourceKey, project: project._id, title: rule.taskTitle, estimateHours: rule.estimateHours, createdBy: rule.createdBy, team: [rule.assignee] } }, { upsert: true, setDefaultsOnInsert: true });
        message = "Создана повторяющаяся задача";
      } else {
        const tasks = await Task.find({ project: project._id, isTrashed: false }).select("title stage dueDate updatedAt").lean();
        const tasksById = new Map(tasks.map((task) => [toId(task._id), task]));
        const matches = tasks.filter((task) => {
          if (task.stage === "completed") return false;
          if (rule.kind === "overdue") return task.dueDate && task.dueDate < now;
          const entry = project.plan.find((item) => toId(item.task) === toId(task._id));
          return entry?.dependencies.some((dep) => tasksById.get(toId(dep))?.stage !== "completed") && task.updatedAt <= new Date(now.getTime() - 2 * 86400000);
        });
        const recipients = normalizeIds([project.owner, project.manager]);
        if (matches.length) {
          await Notice.findOneAndUpdate({ sourceKey: `automation:${key}` }, { $setOnInsert: { sourceKey: `automation:${key}`, team: recipients, task: matches[0]._id, text: `${project.name}: ${rule.kind === "overdue" ? "просроченных" : "заблокированных без обновлений более двух дней"} задач: ${matches.length}`, notiType: "alert" } }, { upsert: true, setDefaultsOnInsert: true });
          publishToUsers(recipients, { type: "notification:new" });
        }
        message = `Найдено задач: ${matches.length}`;
      }
      const completed = await AutomationExecution.updateOne({ _id: execution._id, leaseToken, status: "running" }, { $set: { status: "done", message } });
      if (!completed.modifiedCount) continue;
      await advance(rule, now);
      publishToUsers(memberIds, { type: "task:changed", projectId: toId(project._id) });
      processed++;
    } catch (error) {
      await AutomationExecution.updateOne({ _id: execution._id, leaseToken, status: "running" }, { $set: { status: "failed", message: error.message.slice(0, 250) } });
    }
  }
  return { processed };
};

const advance = (rule, now) => {
  const interval = rule.intervalDays * 86400000;
  const next = new Date(rule.nextRunAt.getTime() + (Math.floor((now - rule.nextRunAt) / interval) + 1) * interval);
  return AutomationRule.updateOne({ _id: rule._id, nextRunAt: rule.nextRunAt }, { $set: { nextRunAt: next } });
};
export const startAutomationWorker = () => {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const ids = await AutomationRule.distinct("project", { enabled: true, nextRunAt: { $lte: new Date() } });
      for (const project of await Project.find({ _id: { $in: ids }, isArchived: false })) await executeProjectRules(project);
      await sendGovernanceReminders();
    } catch { console.error("Automation worker failed; retrying on the next tick"); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 60000);
  timer.unref();
  return timer;
};
