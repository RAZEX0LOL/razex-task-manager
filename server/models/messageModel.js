import mongoose, { Schema } from "mongoose";

const messageSchema = new Schema(
  {
    conversation: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Сообщение может состоять из одних вложений, поэтому текст не обязателен:
    // непустоту «текст или файл» проверяет контроллер.
    text: { type: String, default: "", trim: true },
    attachments: [
      {
        name: { type: String, required: true, trim: true },
        url: { type: String, required: true },
        size: { type: Number, default: 0 },
        mimeType: { type: String, default: "" },
      },
    ],
    readBy: [{ type: Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, createdAt: 1 });
messageSchema.index({ conversation: 1, readBy: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;
