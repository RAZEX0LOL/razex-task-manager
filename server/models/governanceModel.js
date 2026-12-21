import mongoose, { Schema } from "mongoose";

const project = {
  type: Schema.Types.ObjectId,
  ref: "Project",
  required: true,
  index: true,
};
const actor = { type: Schema.Types.ObjectId, ref: "User", required: true };
const baselineSchema = new Schema(
  { project, actor, reason: String, snapshot: Schema.Types.Mixed },
  { timestamps: true },
);
const requirementSchema = new Schema(
  {
    project,
    actor,
    title: String,
    content: String,
    taskIds: [{ type: Schema.Types.ObjectId, ref: "Task" }],
    version: { type: Number, default: 1 },
    revision: { type: Number, default: 1 },
    status: { type: String, default: "pending" },
    approved: Schema.Types.Mixed,
    history: [Schema.Types.Mixed],
    decisionNote: String,
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    dueAt: Date,
  },
  { timestamps: true },
);
const agreementSchema = new Schema(
  {
    project,
    actor,
    kind: { type: String, enum: ["deadline", "document"], required: true },
    title: String,
    reason: String,
    payload: Schema.Types.Mixed,
    version: { type: Number, default: 1 },
    status: { type: String, default: "pending" },
    decisionNote: String,
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    dueAt: Date,
  },
  { timestamps: true },
);
const reportSchema = new Schema(
  {
    project,
    actor,
    start: Date,
    end: Date,
    body: String,
    sources: [Schema.Types.Mixed],
    version: { type: Number, default: 1 },
    status: { type: String, default: "draft" },
    mode: String,
    runId: { type: Schema.Types.ObjectId, ref: "AiRun" },
    publishedAt: Date,
    publishedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
const experimentSchema = new Schema(
  {
    project,
    actor,
    protocol: String,
    method: { type: String, enum: ["manual", "algorithm", "ai"] },
    taskIds: [{ type: Schema.Types.ObjectId, ref: "Task" }],
    input: Schema.Types.Mixed,
    status: { type: String, default: "running" },
    finishedAt: Date,
    accepted: Number,
    edited: Number,
    rejected: Number,
    note: String,
    aiUsage: Schema.Types.Mixed,
  },
  { timestamps: true },
);
experimentSchema.index(
  { project: 1, actor: 1 },
  { unique: true, partialFilterExpression: { status: "running" } },
);

export const Baseline = mongoose.model("Baseline", baselineSchema);
export const Requirement = mongoose.model("Requirement", requirementSchema);
export const Agreement = mongoose.model("Agreement", agreementSchema);
export const CustomerReport = mongoose.model("CustomerReport", reportSchema);
export const Experiment = mongoose.model("Experiment", experimentSchema);
