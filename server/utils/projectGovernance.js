import * as graphlib from "@dagrejs/graphlib";
import { validatePlan, dateKey } from "./planning.js";
import { toId } from "./accessControl.js";

export const criticalPath = (tasks, entries) => {
  validatePlan(entries, tasks);
  const graph = new graphlib.Graph({ directed: true });
  for (const task of tasks) graph.setNode(toId(task._id), task);
  for (const entry of entries)
    for (const dep of entry.dependencies || [])
      graph.setEdge(toId(dep), toId(entry.task));
  const order = graphlib.alg.topsort(graph);
  const rows = new Map();
  for (const id of order) {
    const task = graph.node(id);
    const hours =
      task.stage === "completed"
        ? 0
        : Math.max(0, (task.estimateHours ?? 8) - (task.spentHours || 0));
    const earliest = Math.max(
      0,
      ...(graph.predecessors(id) || []).map((dep) => rows.get(dep).finish),
    );
    rows.set(id, {
      id,
      title: task.title,
      hours,
      earliest,
      finish: earliest + hours,
      assumed: task.estimateHours == null,
    });
  }
  const duration = Math.max(0, ...[...rows.values()].map((row) => row.finish));
  for (const id of [...order].reverse()) {
    const row = rows.get(id);
    const successors = graph.successors(id) || [];
    const latestFinish = successors.length
      ? Math.min(...successors.map((next) => rows.get(next).latest))
      : duration;
    row.latest = latestFinish - row.hours;
    row.slack = Math.max(0, row.latest - row.earliest);
    row.critical = row.hours > 0 && row.slack < 0.001;
  }
  return {
    duration,
    rows: [...rows.values()],
    basis:
      "Оставшиеся трудозатраты в часах. Без ограничений ресурсов и календаря; это не обещанная дата завершения.",
  };
};

const date = (value) => (value ? dateKey(value) : null);
export const compareBaseline = (snapshot, tasks, project) => {
  const previous = new Map(
    snapshot.tasks.map((task) => [toId(task._id), task]),
  );
  const current = new Map(tasks.map((task) => [toId(task._id), task]));
  const rows = [...new Set([...previous.keys(), ...current.keys()])].map(
    (id) => {
      const before = previous.get(id),
        after = current.get(id);
      const completion = after?.activities
        ?.filter((activity) => activity.type === "completed")
        .at(-1)?.date;
      return {
        id,
        title: after?.title || before.title,
        status: !before ? "added" : !after ? "removed" : "existing",
        beforeDate: date(before?.dueDate),
        currentDate: date(after?.dueDate),
        completedAt: after?.stage === "completed" ? date(completion) : null,
        beforeHours: before?.estimateHours ?? null,
        currentHours: after?.estimateHours ?? null,
        spentHours: after?.spentHours ?? null,
        dateDelta:
          before?.dueDate && after?.dueDate
            ? Math.round(
                (new Date(date(after.dueDate)) -
                  new Date(date(before.dueDate))) /
                  86400000,
              )
            : null,
      };
    },
  );
  return {
    rows,
    budget: { before: snapshot.budget, current: project.budget },
    endDate: { before: date(snapshot.endDate), current: date(project.endDate) },
  };
};

export const readiness = (task, entries, tasks) => {
  const entry = entries.find((item) => toId(item.task) === toId(task._id));
  const map = new Map(tasks.map((item) => [toId(item._id), item]));
  const checks = [
    {
      key: "stage",
      label: "Задача завершена",
      passed: task.stage === "completed",
    },
    {
      key: "criteria",
      label: "Критерии приёмки заполнены",
      passed: Boolean(entry?.criteria?.trim()),
    },
    {
      key: "evidence",
      label: "Добавлены материалы результата",
      passed: Boolean(
        task.assets?.length ||
        task.links?.length ||
        task.clientReview?.note?.trim(),
      ),
    },
    {
      key: "dependencies",
      label: "Предшествующие задачи завершены",
      passed: (entry?.dependencies || []).every(
        (id) => map.get(toId(id))?.stage === "completed",
      ),
    },
    {
      key: "subtasks",
      label: "Подзадачи завершены",
      passed: (task.subTasks || []).every((item) => item.isCompleted),
    },
    {
      key: "review",
      label: "Нет открытого запроса на доработку",
      passed: task.clientReview?.status !== "changes requested",
    },
  ];
  return {
    id: toId(task._id),
    title: task.title,
    checks,
    ready: checks.every((check) => check.passed),
    criteria: entry?.criteria || "",
    note: "Проверяется наличие данных, не качество файлов и не фактическое выполнение критериев.",
  };
};

export const summarizeExperiments = (runs) =>
  ["manual", "algorithm", "ai"].map((method) => {
    const items = runs.filter(
      (run) => run.method === method && run.status === "finished",
    );
    const times = items
      .map((run) => (new Date(run.finishedAt) - new Date(run.createdAt)) / 1000)
      .sort((a, b) => a - b);
    const middle = Math.floor(times.length / 2);
    return {
      method,
      count: items.length,
      medianSeconds: times.length
        ? times.length % 2
          ? times[middle]
          : (times[middle - 1] + times[middle]) / 2
        : null,
      accepted: items.reduce((sum, run) => sum + run.accepted, 0),
      edited: items.reduce((sum, run) => sum + run.edited, 0),
      rejected: items.reduce((sum, run) => sum + run.rejected, 0),
    };
  });
