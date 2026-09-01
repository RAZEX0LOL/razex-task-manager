export function buildTaskAccessFilter(taskId, user) {
  const filter = { _id: taskId };

  if (!user.isAdmin) {
    filter.team = user.userId;
  }

  return filter;
}
