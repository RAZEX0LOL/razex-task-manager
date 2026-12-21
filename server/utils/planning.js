import * as graphlib from "@dagrejs/graphlib";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import { toId } from "./accessControl.js";

const day = 86400000;
export const dateKey = (value) => new Date(value).toISOString().slice(0, 10);
export const validatePlan = (entries, tasks) => {
  const allowed = new Set(tasks.map((task) => toId(task._id)));
  const seen = new Set();
  const graph = new graphlib.Graph({ directed: true });
  for (const entry of entries) {
    const id = toId(entry.task);
    if (!allowed.has(id) || seen.has(id)) throw new Error("План содержит недоступную или повторяющуюся задачу");
    seen.add(id);
    graph.setNode(id);
    const dependencies = new Set();
    for (const dependency of entry.dependencies || []) {
      const dep = toId(dependency);
      if (dependencies.has(dep)) throw new Error("Зависимость указана повторно");
      dependencies.add(dep);
      if (!allowed.has(dep)) throw new Error("Зависимость должна принадлежать этому проекту");
      graph.setEdge(dep, id);
    }
  }
  if (!graphlib.alg.isAcyclic(graph)) throw new Error("Зависимости образуют цикл");
  return graphlib.alg.topsort(graph);
};

export const assertTaskUnblocked = async (task, nextStage) => {
  if (!task.project || nextStage === "todo" || nextStage === task.stage) return;
  const project = await Project.findById(task.project).select("plan");
  const dependencies = project?.plan?.find((entry) => toId(entry.task) === toId(task._id))?.dependencies || [];
  if (!dependencies.length) return;
  const completed = await Task.countDocuments({ _id: { $in: dependencies }, isTrashed: false, stage: "completed" });
  if (completed !== dependencies.length) throw new Error("Сначала завершите задачи, от которых зависит эта работа");
};

// Резервируем часы по рабочим дням. Внешние проекты участвуют только нагрузкой,
// их названия и содержимое не возвращаются в ответе планировщика.
export const buildSchedule = ({ tasks, users, entries = [], externalTasks = [], startDate, absence }) => {
  const start = new Date(`${dateKey(startDate || new Date())}T00:00:00Z`).getTime();
  const userMap = new Map(users.map((user) => [toId(user._id), user]));
  const graph = new graphlib.Graph({ directed: true });
  validatePlan(entries, tasks);
  const plan = new Map(entries.map((entry) => [toId(entry.task), entry]));
  tasks.forEach((task) => graph.setNode(toId(task._id)));
  entries.forEach((entry) => (entry.dependencies || []).forEach((dep) => graph.setEdge(toId(dep), toId(entry.task))));
  const taskMap = new Map(tasks.map((task) => [toId(task._id), task]));
  const used = new Map();
  const capacity = (id, timestamp) => {
    const user = userMap.get(id);
    if (!user || !user.isActive) return 0;
    const days = user.workDays ?? [1, 2, 3, 4, 5];
    if (!days.length) return 0;
    const key = dateKey(timestamp);
    const off = [...(user.timeOff || []), ...(absence?.userId === id ? [absence] : [])];
    if (!days.includes(new Date(timestamp).getUTCDay()) || off.some((range) => key >= dateKey(range.start) && key <= dateKey(range.end))) return 0;
    return Math.min(16, (user.weeklyCapacityHours ?? 40) / days.length);
  };
  const allocate = (ids, hours, earliest) => {
    const reservations = new Map(used);
    let first = null;
    let end = earliest;
    for (const id of ids) {
      let remaining = hours / ids.length;
      for (let offset = 0; remaining > 0.001 && offset < 730; offset++) {
        const timestamp = earliest + offset * day;
        const key = `${id}:${dateKey(timestamp)}`;
        const available = Math.max(0, capacity(id, timestamp) - (used.get(key) || 0));
        if (!available) continue;
        const portion = Math.min(remaining, available);
        used.set(key, (used.get(key) || 0) + portion);
        remaining -= portion;
        first = first === null ? timestamp : Math.min(first, timestamp);
        end = Math.max(end, timestamp);
      }
      if (remaining > 0.001) {
        used.clear();
        for (const [key, value] of reservations) used.set(key, value);
        return { start: null, end: null };
      }
    }
    return { start: first ?? earliest, end };
  };
  const externalHours = {};
  for (const task of externalTasks) {
    const allIds = [...new Set((task.team || []).map(toId))];
    const ids = allIds.filter((id) => userMap.has(id));
    const hours = Math.max(0, (task.estimateHours ?? 8) - (task.spentHours || 0));
    for (const id of ids) {
      const portion = hours / Math.max(1, allIds.length);
      externalHours[id] = (externalHours[id] || 0) + portion;
      allocate([id], portion, start);
    }
  }
  const rows = new Map();
  for (const id of graphlib.alg.topsort(graph)) {
    const task = taskMap.get(id);
    const entry = plan.get(id);
    const dependencies = (entry?.dependencies || []).map(toId);
    const incomplete = dependencies.filter((dep) => taskMap.get(dep)?.stage !== "completed");
    const base = { id, title: task.title, stage: task.stage, dueDate: task.dueDate, dependencies, blocked: incomplete.length > 0, assumedEstimate: task.estimateHours == null };
    if (task.stage === "completed") { rows.set(id, { ...base, start: dateKey(start), end: dateKey(start), hours: 0 }); continue; }
    if (incomplete.some((dep) => !rows.get(dep)?.end)) { rows.set(id, { ...base, start: null, end: null, warning: "Зависимость не запланирована" }); continue; }
    const earliest = Math.max(start, entry?.earliestStart ? new Date(`${dateKey(entry.earliestStart)}T00:00:00Z`).getTime() : start, ...incomplete.map((dep) => new Date(rows.get(dep).end).getTime() + day));
    const ids = [...new Set((task.team || []).map(toId))];
    const hours = Math.max(0, (task.estimateHours ?? 8) - (task.spentHours || 0));
    if (!ids.length) { rows.set(id, { ...base, hours, start: null, end: null, warning: "Не назначен доступный исполнитель" }); continue; }
    const allocation = allocate(ids, hours, earliest);
    rows.set(id, { ...base, hours, start: allocation.start === null ? null : dateKey(allocation.start), end: allocation.end === null ? null : dateKey(allocation.end), warning: allocation.end === null ? "Не удалось разместить в горизонте 730 дней" : undefined, late: allocation.end !== null && task.dueDate ? dateKey(allocation.end) > dateKey(task.dueDate) : false });
  }
  return { rows: [...rows.values()], externalHours, startDate: dateKey(start), assumptions: ["Без оценки используется 8 часов", "Часы делятся поровну между исполнителями", "Внешняя незавершённая работа резервируется первой", "Зависимая задача начинается на следующий рабочий день"] };
};
