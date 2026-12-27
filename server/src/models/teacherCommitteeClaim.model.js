import mongoose from "mongoose";

// One claim per teacher on an active committee (chairman or member). The unique
// index on `teacher` is the database-level lock that stops two concurrent requests
// from putting the same teacher on two committees: a transaction would need a
// replica set, an index does not. Tabulators are not claimed.
const teacherCommitteeClaimSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
      unique: true,
      index: true,
    },
    committee: { type: mongoose.Schema.Types.ObjectId, ref: "ExamCommittee", default: null },
    session: { type: mongoose.Schema.Types.ObjectId, ref: "Session", required: true },
    semester: { type: Number, required: true, min: 1, max: 10 },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
  },
  { timestamps: true }
);

export default mongoose.model("TeacherCommitteeClaim", teacherCommitteeClaimSchema);
