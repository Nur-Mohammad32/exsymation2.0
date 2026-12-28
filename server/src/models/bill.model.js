import mongoose from "mongoose";

const billSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true },
    proceedings: { type: mongoose.Schema.Types.ObjectId, ref: "Proceedings", required: true },
    // Which format it was made with. See config/billTemplate.js.
    template: { type: String, required: true },
    // Names, batch, session and semester as they were when generated.
    header: { type: mongoose.Schema.Types.Mixed, required: true },
    // [{ row, label, detail, cells, unit, quantity, rate, amount }]. `row` and `cells` place it on the printed form.
    items: { type: mongoose.Schema.Types.Mixed, required: true },
    // Sum of the lines that have an amount. `complete` is false while any line has none.
    total: { type: Number, required: true },
    complete: { type: Boolean, required: true },
  },
  { timestamps: true, minimize: false }
);

// One bill per teacher and document. Generating again refreshes it.
billSchema.index({ teacher: 1, proceedings: 1 }, { unique: true });

export default mongoose.model("Bill", billSchema);
