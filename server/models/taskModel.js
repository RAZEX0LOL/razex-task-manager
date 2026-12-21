import mongoose, { Schema } from "mongoose";

const taskSchema = new Schema(
  {
    title: { type: String, required: true },
    // Срок не обязателен: не у всякой задачи он есть.
    dueDate: { type: Date },
    // Плановая и фактическая трудоёмкость в часах. Загрузка по числу задач
    // приравнивает «поправить опечатку» к «переписать биллинг».
    estimateHours: { type: Number, min: 0, max: 1000 },
    spentHours: { type: Number, min: 0, max: 10000, default: 0 },
    priority: {
      type: String,
      default: "normal",
      enum: ["high", "medium", "normal", "low"],
    },
    stage: {
      type: String,
      default: "todo",
      enum: ["todo", "in progress", "completed"],
    },
    completedAt: Date,
    activities: [
      {
        type: {
          type: String,
          default: "assigned",
          enum: [
            "assigned",
            "started",
            "in progress",
            "bug",
            "completed",
            "commented",
          ],
        },
        activity: String,
        date: { type: Date, default: Date.now },
        by: { type: Schema.Types.ObjectId, ref: "User" },
        // Кого упомянули в комментарии — им уходит уведомление.
        mentions: [{ type: Schema.Types.ObjectId, ref: "User" }],
      },
    ],
    subTasks: [
      {
        title: String,
        date: Date,
        tag: String,
        isCompleted: Boolean,
      },
    ],
    description: String,
    assets: [String],
    links: [String],
    project: { type: Schema.Types.ObjectId, ref: "Project" },
    team: [{ type: Schema.Types.ObjectId, ref: "User" }],
    // Автор задачи: от него зависит, может ли человек её править.
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    sourceKey: { type: String },
    // Заявку от заказчика видно сразу, чтобы менеджер мог её разобрать.
    source: {
      type: String,
      enum: ["internal", "client"],
      default: "internal",
    },
    clientReview: {
      status: {
        type: String,
        enum: ["not requested", "pending", "approved", "changes requested"],
        default: "not requested",
      },
      note: { type: String, default: "" },
      requestedBy: { type: Schema.Types.ObjectId, ref: "User" },
      requestedAt: Date,
      reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
      reviewedAt: Date,
    },
    isTrashed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Под основные выборки: список задач, доска, дашборд и метрики проектов.
taskSchema.index({ isTrashed: 1, _id: -1 });
taskSchema.index({ isTrashed: 1, stage: 1 });
taskSchema.index({ team: 1, isTrashed: 1 });
taskSchema.index({ project: 1, isTrashed: 1 });
taskSchema.index({ isTrashed: 1, stage: 1, dueDate: 1 });
taskSchema.index({ sourceKey: 1 }, { unique: true, partialFilterExpression: { sourceKey: { $type: "string" } } });

const Task = mongoose.model("Task", taskSchema);

export default Task;
