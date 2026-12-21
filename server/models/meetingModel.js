import mongoose, { Schema } from "mongoose";

const meetingSchema = new Schema({
  title: { type: String, required: true, maxlength: 200 },
  conversation: { type: Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
  project: { type: Schema.Types.ObjectId, ref: "Project" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  participants: [{ user: { type: Schema.Types.ObjectId, ref: "User" }, consentAt: Date }],
  status: { type: String, enum: ["live", "ended"], default: "live" },
  endedAt: Date,
  recording: {
    status: { type: String, enum: ["none", "starting", "recording", "stopping", "ready", "failed"], default: "none" },
    egressId: String,
    startedAt: Date,
    error: String,
  },
  processing: {
    status: { type: String, enum: ["idle", "queued", "transcribing", "analyzing", "ready", "failed"], default: "idle" },
    leaseToken: String,
    leaseUntil: Date,
    error: String,
    requestedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  transcript: { type: String, maxlength: 100000 },
  analysis: { type: Schema.Types.Mixed },
}, { timestamps: true });
meetingSchema.index({ "participants.user": 1, createdAt: -1 });
export default mongoose.model("Meeting", meetingSchema);

const goalSchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
  onTimePercent: { type: Number, min: 0, max: 100, default: 90 },
  completionCount: { type: Number, min: 0, max: 100000, default: 10 },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });
export const TeamGoal = mongoose.model("TeamGoal", goalSchema);
