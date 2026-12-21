import mongoose, { Schema } from "mongoose";

const noticeSchema = new Schema(
  {
    team: [{ type: Schema.Types.ObjectId, ref: "User" }],
    text: { type: String },
    sourceKey: String,
    project: { type: Schema.Types.ObjectId, ref: "Project" },
    projectSection: { type: String, enum: ["approvals", "reports"], default: "approvals" },
    task: { type: Schema.Types.ObjectId, ref: "Task" },
    // Уведомления о новых сообщениях ведут в беседу, а не в задачу.
    conversation: { type: Schema.Types.ObjectId, ref: "Conversation" },
    notiType: { type: String, default: "alert", enum: ["alert", "message"] },
    isRead: [{ type: Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

noticeSchema.index({ team: 1, createdAt: -1 });
noticeSchema.index({ conversation: 1, team: 1 });
noticeSchema.index({ sourceKey: 1 }, { unique: true, partialFilterExpression: { sourceKey: { $type: "string" } } });

const Notice = mongoose.model("Notice", noticeSchema);

export default Notice;
