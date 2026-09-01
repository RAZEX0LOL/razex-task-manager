import mongoose, { Schema } from "mongoose";

const milestoneSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    status: {
      type: String,
      enum: ["planned", "in progress", "completed", "blocked"],
      default: "planned",
    },
    dueDate: Date,
    completedAt: Date,
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const projectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true },
    description: { type: String, default: "" },
    status: {
      type: String,
      enum: ["planning", "active", "on hold", "completed", "archived"],
      default: "planning",
    },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    manager: { type: Schema.Types.ObjectId, ref: "User" },
    members: [{ type: Schema.Types.ObjectId, ref: "User" }],
    clients: [{ type: Schema.Types.ObjectId, ref: "User" }],
    startDate: Date,
    endDate: Date,
    budget: { type: Number, min: 0, default: 0 },
    slaDays: { type: Number, min: 1, default: 7 },
    milestones: [milestoneSchema],
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

projectSchema.index({ name: "text", code: "text", description: "text" });
projectSchema.index({ status: 1, isArchived: 1 });
projectSchema.index({ owner: 1, manager: 1 });

const Project = mongoose.model("Project", projectSchema);

export default Project;
