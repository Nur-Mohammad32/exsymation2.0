import mongoose from "mongoose";

import { DUTY_KEYS, UNIT_KEYS } from "../config/duties.js";

// One person's one duty. Kept as separate rows so individual bills can be built
// from a published document later.
const lineSchema = new mongoose.Schema({
  duty: { type: String, enum: DUTY_KEYS, required: true },
  // null for the external member, who has no account.
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", default: null },
  name: { type: String, required: true },
  detail: { type: String, default: "" },
  unit: { type: String, enum: UNIT_KEYS, required: true },
  // null means the chairman still has to enter it.
  quantity: { type: Number, min: 0, default: null },
  rate: { type: Number, min: 0, default: null },
});

const proceedingsSchema = new mongoose.Schema(
  {
    committee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExamCommittee",
      required: true,
      index: true,
    },
    version: { type: Number, required: true },
    status: { type: String, enum: ["draft", "verified", "published"], default: "draft" },
    // True until published. The unique index below allows one open document per committee.
    open: { type: Boolean, default: true },
    // Goes up with every change, so nobody verifies something they have not seen.
    revision: { type: Number, default: 1 },
    university: { type: String, trim: true, maxlength: 200, default: "" },
    department: { type: String, trim: true, maxlength: 200, default: "" },
    remarks: { type: String, trim: true, maxlength: 3000, default: "" },
    // Copy of the batch, members, courses and exams when generated.
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    // Fingerprint of the assignments it was generated from.
    sourceHash: { type: String, required: true },
    lines: { type: [lineSchema], default: [] },
    recipients: [{ type: mongoose.Schema.Types.ObjectId, ref: "Teacher", index: true }],
    verifiedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    // The exact file that was published. Drafts are rendered on demand.
    pdf: { type: Buffer, select: false },
  },
  { timestamps: true, minimize: false }
);

proceedingsSchema.index({ committee: 1, version: 1 }, { unique: true });
proceedingsSchema.index(
  { committee: 1, open: 1 },
  { unique: true, partialFilterExpression: { open: true } }
);

export default mongoose.model("Proceedings", proceedingsSchema);
