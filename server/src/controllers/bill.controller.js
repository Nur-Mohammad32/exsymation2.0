import mongoose from "mongoose";

import { findOwnBill, generateBill, listBills } from "../services/bill.service.js";
import { renderBill } from "../services/billPdf.js";
import { writeAudit } from "../utils/audit.js";

const shape = ({ _id, proceedings, header, items, total, complete, updatedAt }) => ({
  ...{ _id, proceedings, header, items, total, complete, updatedAt },
});

// POST /api/proceedings/:id/bill — only for a teacher the document was sent to.
async function createBill(req, res, next) {
  try {
    const bill = await generateBill(req.params.id, req.user.sub);
    await writeAudit({
      actor: new mongoose.Types.ObjectId(req.user.sub),
      actorType: "teacher",
      action: "bill.generate",
      entity: "Bill",
      entityId: bill._id,
      meta: { proceedings: bill.proceedings, total: bill.total },
    });
    return res.status(201).json({ data: shape(bill) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/remunerations — the signed-in teacher's own bills.
async function getBills(req, res, next) {
  try {
    return res.json({ data: (await listBills(req.user.sub)).map(shape) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/remunerations/:id/pdf
async function downloadBill(req, res, next) {
  try {
    const pdf = await renderBill(await findOwnBill(req.params.id, req.user.sub));
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline; filename=\"bill.pdf\"",
      "Cache-Control": "private, no-store",
    });
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
}

export { createBill, getBills, downloadBill };
