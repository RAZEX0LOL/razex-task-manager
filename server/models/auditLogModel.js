import mongoose, { Schema } from "mongoose";

const auditChangeSchema = new Schema(
  {
    field: { type: String, required: true },
    from: Schema.Types.Mixed,
    to: Schema.Types.Mixed,
  },
  { _id: false }
);

const auditLogSchema = new Schema(
  {
    entityType: {
      type: String,
      enum: ["project", "task"],
      required: true,
    },
    entity: { type: Schema.Types.ObjectId, required: true },
    project: { type: Schema.Types.ObjectId, ref: "Project" },
    task: { type: Schema.Types.ObjectId, ref: "Task" },
    action: { type: String, required: true },
    message: { type: String, required: true },
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    changes: [auditChangeSchema],
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

auditLogSchema.index({ project: 1, createdAt: -1 });
auditLogSchema.index({ task: 1, createdAt: -1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
