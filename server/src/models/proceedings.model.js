import mongoose from "mongoose";

const proceedingsSchema = new mongoose.Schema(
  {
    committee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExamCommittee",
      required: true,
      index: true,
    },
    // Each of the committee's two semesters has its own document.
    semester: { type: Number, required: true, min: 1, max: 10 },
    version: { type: Number, required: true },
    // "verified" is shown as finalized, and "published" as sent. It is never public.
    status: { type: String, enum: ["draft", "verified", "published"], default: "draft" },
    // True until sent. The unique index below allows one open document per semester.
    open: { type: Boolean, default: true },
    // Goes up with every change, so nobody verifies something they have not seen.
    revision: { type: Number, default: 1 },
    university: { type: String, trim: true, maxlength: 200, default: "" },
    department: { type: String, trim: true, maxlength: 200, default: "" },
    // Copy of the batch, members, courses and exams when generated.
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    // Fingerprint of the assignments it was generated from.
    sourceHash: { type: String, required: true },
    // Rows of each section, by the keys in config/proceedingsLayout.js.
    sections: { type: mongoose.Schema.Types.Mixed, required: true },
    vivaCount: { type: String, trim: true, maxlength: 10, default: "" },
    // Every teacher named in the sections, once each.
    recipients: [{ type: mongoose.Schema.Types.ObjectId, ref: "Teacher", index: true }],
    verifiedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    // The exact file that was sent. Drafts are rendered on demand.
    pdf: { type: Buffer, select: false },
  },
  { timestamps: true, minimize: false }
);

proceedingsSchema.index({ committee: 1, semester: 1, version: 1 }, { unique: true });
proceedingsSchema.index(
  { committee: 1, semester: 1, open: 1 },
  { unique: true, partialFilterExpression: { open: true } }
);

export default mongoose.model("Proceedings", proceedingsSchema);
