const SYSTEM_ROLES = ["admin", "manager", "employee", "client"];

const toId = (value) => value?._id?.toString?.() || value?.toString?.();

const flatten = (value) =>
  Array.isArray(value) ? value.flatMap((item) => flatten(item)) : [value];

const normalizeIds = (value) => {
  if (!value) return [];
  const items = flatten(value);
  return [...new Set(items.map(toId).filter(Boolean))];
};

const normalizeSystemRole = (value, fallback = "employee") => {
  const normalized = value?.toString?.().trim().toLowerCase();
  return SYSTEM_ROLES.includes(normalized) ? normalized : fallback;
};

const getEffectiveSystemRole = (user) => {
  if (!user) return "employee";
  if (user.systemRole) return normalizeSystemRole(user.systemRole);
  return user.isAdmin ? "admin" : "employee";
};

const isAdminUser = (user) =>
  Boolean(user?.isAdmin) || getEffectiveSystemRole(user) === "admin";

const canManageWork = (user) =>
  isAdminUser(user) || getEffectiveSystemRole(user) === "manager";

const isClientUser = (user) => getEffectiveSystemRole(user) === "client";

const canAccessProject = (project, user) => {
  if (!project || !user) return false;
  if (isAdminUser(user)) return true;

  const userId = toId(user.userId || user._id);
  const allowedIds = normalizeIds([
    project.owner,
    project.manager,
    ...(project.members || []),
    ...(project.clients || []),
  ]);

  return allowedIds.includes(userId);
};

const canManageProject = (project, user) => {
  if (!project || !user) return false;
  if (isAdminUser(user)) return true;

  const userId = toId(user.userId || user._id);
  return [project.owner, project.manager].map(toId).includes(userId);
};

export {
  SYSTEM_ROLES,
  canAccessProject,
  canManageProject,
  canManageWork,
  getEffectiveSystemRole,
  isAdminUser,
  isClientUser,
  normalizeIds,
  normalizeSystemRole,
  toId,
};
