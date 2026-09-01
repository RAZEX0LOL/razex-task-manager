import AuditLog from "../models/auditLogModel.js";

const normalizeAuditValue = (value) => {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => normalizeAuditValue(item));
  if (value?._id) return value._id.toString();
  if (value?.toString && typeof value !== "object") return value.toString();
  return value;
};

const createAuditLog = async ({
  action,
  actor,
  changes = [],
  entity,
  entityType,
  message,
  metadata,
  project,
  task,
}) => {
  if (!actor || !entity || !entityType || !action || !message) return null;

  return AuditLog.create({
    action,
    actor,
    changes: changes.map((change) => ({
      field: change.field,
      from: normalizeAuditValue(change.from),
      to: normalizeAuditValue(change.to),
    })),
    entity,
    entityType,
    message,
    metadata,
    project,
    task,
  });
};

export default createAuditLog;
