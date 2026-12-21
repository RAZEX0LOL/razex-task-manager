import mongoose, { Schema } from "mongoose";

const project = { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true };
const actor = { type: Schema.Types.ObjectId, ref: "User", required: true };
const documentSchema = new Schema({
  project, title: { type: String, required: true, maxlength: 200 },
  content: { type: String, required: true, maxlength: 50000 },
  visibility: { type: String, enum: ["team", "project"], default: "team" },
  allowAI: { type: Boolean, default: false },
  version: { type: Number, default: 1 },
  revisions: [{ title: String, content: String, actor, date: Date, version: Number }],
  createdBy: actor, updatedBy: actor, archived: { type: Boolean, default: false },
}, { timestamps: true });

const changeSchema = new Schema({
  project, title: { type: String, required: true, maxlength: 200 },
  description: { type: String, required: true, maxlength: 10000 },
  status: { type: String, enum: ["proposed", "assessed", "approved", "rejected", "implemented"], default: "proposed" },
  version: { type: Number, default: 1 },
  assessment: { note: String, hours: Number, budgetDelta: Number, daysDelta: Number },
  decisionNote: String, createdBy: actor, assessedBy: { type: Schema.Types.ObjectId, ref: "User" },
  decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
  task: { type: Schema.Types.ObjectId, ref: "Task" },
}, { timestamps: true });

const templateSchema = new Schema({
  project, name: { type: String, required: true, maxlength: 200 },
  items: [{ title: String, description: String, estimateHours: Number, criteria: String }],
  createdBy: actor,
}, { timestamps: true });

const ruleSchema = new Schema({
  project, name: String,
  kind: { type: String, enum: ["overdue", "blocked", "recurring"], required: true },
  enabled: { type: Boolean, default: true },
  intervalDays: { type: Number, default: 7, min: 1, max: 365 },
  nextRunAt: { type: Date, default: Date.now },
  taskTitle: String, estimateHours: { type: Number, default: 1 },
  assignee: { type: Schema.Types.ObjectId, ref: "User" },
  createdBy: actor,
}, { timestamps: true });

const executionSchema = new Schema({
  key: { type: String, unique: true, required: true }, project,
  rule: { type: Schema.Types.ObjectId, ref: "AutomationRule" },
  status: { type: String, enum: ["running", "done", "failed"], default: "running" },
  message: String, leaseUntil: Date, leaseToken: String,
}, { timestamps: true });

const aiRunSchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", index: true }, actor, operation: String, hash: String,
  status: String, model: String, inputTokens: Number, outputTokens: Number,
  estimatedCost: Number, latencyMs: Number,
  result: Schema.Types.Mixed,
  feedback: { type: String, enum: ["accepted", "rejected"] },
}, { timestamps: true });
aiRunSchema.index({ project: 1, actor: 1, hash: 1, createdAt: -1 });
const budgetSchema = new Schema({
  key: { type: String, unique: true }, used: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
});

export const KnowledgeDocument = mongoose.model("KnowledgeDocument", documentSchema);
export const ChangeRequest = mongoose.model("ChangeRequest", changeSchema);
export const ProjectTemplate = mongoose.model("ProjectTemplate", templateSchema);
export const AutomationRule = mongoose.model("AutomationRule", ruleSchema);
export const AutomationExecution = mongoose.model("AutomationExecution", executionSchema);
export const AiRun = mongoose.model("AiRun", aiRunSchema);
export const AiBudget = mongoose.model("AiBudget", budgetSchema);

const planImportSchema = new Schema({
  project, requestId: { type: String, required: true }, actor,
  hash: { type: String, required: true },
  taskIds: [{ type: Schema.Types.ObjectId, ref: "Task" }],
}, { timestamps: true });
planImportSchema.index({ project: 1, requestId: 1 }, { unique: true });
export const PlanImport = mongoose.model("PlanImport", planImportSchema);

const planDraftSchema = new Schema({
  project, actor, requestId: { type: String, required: true },
  version: { type: Number, default: 1 },
  assignee: { type: String, default: "" },
  items: { type: [Schema.Types.Mixed], required: true },
}, { timestamps: true });
planDraftSchema.index({ project: 1, actor: 1, requestId: 1 }, { unique: true });
export const PlanDraft = mongoose.model("PlanDraft", planDraftSchema);
