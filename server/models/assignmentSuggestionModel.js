import mongoose, { Schema } from "mongoose";

const candidateSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    score: { type: Number, default: 0 },
    level: { type: String, enum: ["high", "medium", "low"], default: "low" },
  },
  { _id: false }
);

// Лог рекомендаций: без него нельзя сказать, попадает ли алгоритм подбора
// в реальные решения руководителя, а значит нечем оценить его качество.
const assignmentSuggestionSchema = new Schema(
  {
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: Schema.Types.ObjectId, ref: "Project" },
    task: { type: Schema.Types.ObjectId, ref: "Task" },
    title: { type: String, default: "" },
    recommendedRole: { type: String, default: "General" },
    confidence: { type: Number, default: 0 },
    source: { type: String, enum: ["openai", "heuristic"], default: "heuristic" },
    candidates: [candidateSchema],
    // Что в итоге сделал человек: взял верхнего кандидата, кого-то из списка
    // или назначил мимо рекомендаций.
    outcome: {
      type: String,
      enum: ["pending", "top", "listed", "rejected"],
      default: "pending",
    },
    assignedUsers: [{ type: Schema.Types.ObjectId, ref: "User" }],
    decidedAt: Date,
  },
  { timestamps: true }
);

assignmentSuggestionSchema.index({ createdAt: -1 });
assignmentSuggestionSchema.index({ outcome: 1, createdAt: -1 });

const AssignmentSuggestion = mongoose.model(
  "AssignmentSuggestion",
  assignmentSuggestionSchema
);

export default AssignmentSuggestion;
