import mongoose from "mongoose";

const routineSchema = new mongoose.Schema(
  {
    session: { type: mongoose.Schema.Types.ObjectId, ref: "Session", required: true, index: true },
    semester: { type: Number, required: true, min: 1, max: 10 },
    kind: { type: String, enum: ["theory", "lab"], index: true },
    // Exact period, used to detect overlapping duties.
    startsAt: { type: Date },
    endsAt: { type: Date },
    // Same period for display: the start instant and "HH:MM-HH:MM" university time.
    date: { type: Date, required: true },
    time: { type: String, required: true, trim: true, maxlength: 16 },
    // Rows saved before this field existed have no status and count as published.
    status: { type: String, enum: ["draft", "published"], default: "draft" },
    publishedAt: { type: Date, default: null },
    // Renamed from inv_list. Used by getRoles(invigilator).
    invigilators: [{ type: mongoose.Schema.Types.ObjectId, ref: "Teacher", index: true }],
    // Renamed from course_id.
    course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true, index: true },
  },
  { timestamps: true }
);

routineSchema.index({ session: 1, semester: 1, date: 1 });
routineSchema.index({ invigilators: 1, startsAt: 1, endsAt: 1 });

// Drafts are visible to the exam committee only, never as a teacher's duty.
export const PUBLISHED = { status: { $ne: "draft" } };

export default mongoose.model("Routine", routineSchema);
