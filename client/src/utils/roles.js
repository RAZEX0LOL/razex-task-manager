const SYSTEM_ROLES = ["admin", "manager", "employee", "client"];

export const SYSTEM_ROLE_LABELS = {
  admin: "Администратор",
  manager: "Руководитель",
  employee: "Сотрудник",
  client: "Заказчик",
};

const normalizeSystemRole = (user) => {
  const role = user?.systemRole?.toString?.().trim().toLowerCase();

  if (SYSTEM_ROLES.includes(role)) return role;
  return user?.isAdmin ? "admin" : "employee";
};

const isAdmin = (user) => Boolean(user?.isAdmin) || normalizeSystemRole(user) === "admin";

const isManager = (user) => normalizeSystemRole(user) === "manager";

const isEmployee = (user) => normalizeSystemRole(user) === "employee";

const isClient = (user) => normalizeSystemRole(user) === "client";

const canManageWork = (user) => isAdmin(user) || isManager(user);

// Задачу заводит кто угодно: сотрудник — себе, заказчик — как заявку.
// Что именно он сможет указать, решает сервер.
const canCreateTask = (user) => Boolean(user);

// Автор правит свою задачу; заказчик — только пока её не взяли в работу.
const canEditTask = (user, task) => {
  if (canManageWork(user)) return true;

  const authorId = toId(task?.createdBy);

  if (!authorId || authorId !== toId(user?._id || user?.userId)) return false;
  if (isClient(user)) return task?.stage === "todo";

  return true;
};

const canManageUsers = (user) => isAdmin(user);

const canViewTeamReports = (user) => canManageWork(user);

const canUseTrash = (user) => isAdmin(user);

const toId = (value) => value?._id?.toString?.() || value?.toString?.();

const isTaskAssignee = (user, task) => {
  const userId = toId(user?._id || user?.userId);
  if (!userId) return false;

  return (task?.team || []).map(toId).includes(userId);
};

const canUpdateTaskProgress = (user, task) =>
  canManageWork(user) || (isEmployee(user) && isTaskAssignee(user, task));

const hasAnyRole = (user, roles = []) => {
  const normalizedRoles = roles.map((role) => role.toString().toLowerCase());

  return normalizedRoles.includes(normalizeSystemRole(user));
};

export {
  canCreateTask,
  canEditTask,
  canManageUsers,
  canManageWork,
  canUpdateTaskProgress,
  canUseTrash,
  canViewTeamReports,
  hasAnyRole,
  isAdmin,
  isClient,
  isEmployee,
  isManager,
  isTaskAssignee,
  normalizeSystemRole,
};
