const dayEnd = (date) => new Date(`${new Date(date).toISOString().slice(0, 10)}T23:59:59.999Z`);
export const taskCompletionDate = (task) => {
  if (task.stage !== "completed") return null;
  if (task.completedAt) return new Date(task.completedAt);
  const activities = task.activities || [];
  const latest = [...activities].reverse().find((item) => ["completed", "started", "in progress"].includes(item.type));
  return latest?.type === "completed" && latest.date ? new Date(latest.date) : null;
};
export const summarizeTeam = (tasks, from, to, now = new Date()) => {
  const completed = tasks.filter((task) => {
    const date = taskCompletionDate(task);
    return date && date >= from && date <= to;
  });
  const dated = completed.filter((task) => task.dueDate);
  const onTime = dated.filter((task) => taskCompletionDate(task) <= dayEnd(task.dueDate));
  const durations = completed.map((task) => (taskCompletionDate(task) - new Date(task.createdAt)) / 86400000).filter((days) => Number.isFinite(days) && days >= 0).sort((a, b) => a - b);
  const estimated = completed.filter((task) => Number.isFinite(task.estimateHours));
  const round = (n) => Math.round(n * 10) / 10;
  return {
    completed: completed.length,
    onTimePercent: dated.length ? round(onTime.length / dated.length * 100) : null,
    withDeadline: dated.length,
    active: tasks.filter((task) => task.stage !== "completed").length,
    overdue: tasks.filter((task) => task.stage !== "completed" && task.dueDate && dayEnd(task.dueDate) < now).length,
    medianCycleDays: durations.length ? round((durations[Math.floor((durations.length - 1) / 2)] + durations[Math.floor(durations.length / 2)]) / 2) : null,
    estimateHours: estimated.length ? round(estimated.reduce((sum, task) => sum + task.estimateHours, 0)) : null,
    spentHours: round(completed.reduce((sum, task) => sum + (task.spentHours || 0), 0)),
    unknownCompletionDates: tasks.filter((task) => task.stage === "completed" && !taskCompletionDate(task)).length,
    approved: completed.filter((task) => task.clientReview?.status === "approved").length,
    changesRequested: tasks.filter((task) => task.clientReview?.status === "changes requested").length,
    taskIds: completed.map((task) => String(task._id)),
  };
};
