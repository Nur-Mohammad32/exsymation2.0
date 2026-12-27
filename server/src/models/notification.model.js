import mongoose from "mongoose";

const recipientSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true, index: true },
    readAt: { type: Date, default: null },
  },
  { _id: false }
);

const notificationSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true, index: true },
    to: { type: [recipientSchema], default: [] },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // Page in the client to open, such as "/documents".
    link: { type: String, trim: true, maxlength: 200, default: null },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ "to.teacher": 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
