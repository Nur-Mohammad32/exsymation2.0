import { BILL_LINES, BILL_VERSION, quantityOf } from "../config/billTemplate.js";
import { UNITS } from "../config/duties.js";
import { SECTIONS } from "../config/proceedingsLayout.js";
import Bill from "../models/bill.model.js";
import Proceedings from "../models/proceedings.model.js";
import Teacher from "../models/teacher.model.js";
import { httpError, objectId } from "./committeeEligibility.js";
import { getRates } from "./paymentRate.service.js";
import { replacedIds, wasSentTo } from "./proceedings.service.js";

// One line for every row of the document that names the teacher.
function linesFor(doc, teacherId, rates) {
  const rateOf = new Map(rates.map((row) => [row.duty, row]));
  return SECTIONS.filter((section) => BILL_LINES[section.key]).flatMap(({ key, title }) =>
    doc.sections[key]
      .filter((row) => row.teacher === teacherId)
      .map((row) => {
        const { duty, detail } = BILL_LINES[key];
        const { unit, rate } = rateOf.get(duty);
        const quantity = quantityOf(unit, key, row, doc);
        const amount =
          rate === null || quantity === null ? null : Math.round(quantity * rate * 100) / 100;
        return { label: title, detail: detail?.(row) || "", unit: UNITS[unit], quantity, rate, amount };
      })
  );
}

async function generateBill(proceedingsId, teacherId) {
  const doc = await Proceedings.findById(objectId(proceedingsId, "Invalid id")).lean();
  // The same answer whether it does not exist or was not sent to this teacher.
  if (!doc || !wasSentTo(doc, teacherId)) throw httpError("Document not found", 404);
  if ((await replacedIds([doc])).size > 0) {
    throw httpError("A corrected version has replaced this document, so it cannot be billed", 409);
  }
  const [rates, teacher] = await Promise.all([getRates(), Teacher.findById(teacherId).select("name").lean()]);
  const items = linesFor(doc, String(teacherId), rates);
  if (items.length === 0) throw httpError("This document has nothing to bill for you", 409);

  const { batch, session } = doc.snapshot;
  const { semester, version, university, department } = doc;
  const amounts = items.map((item) => item.amount || 0);
  return Bill.findOneAndUpdate(
    { teacher: teacherId, proceedings: doc._id },
    {
      $set: {
        template: BILL_VERSION,
        header: { name: teacher.name, batch, session, semester, version, university, department },
        items,
        total: Math.round(amounts.reduce((sum, value) => sum + value, 0) * 100) / 100,
        complete: items.every((item) => item.amount !== null),
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true }
  ).lean();
}

const listBills = (teacherId) => Bill.find({ teacher: teacherId }).sort({ updatedAt: -1 }).lean();

async function findOwnBill(id, teacherId) {
  const bill = await Bill.findOne({ _id: objectId(id, "Invalid id"), teacher: teacherId }).lean();
  if (!bill) throw httpError("Bill not found", 404);
  return bill;
}

export { generateBill, listBills, findOwnBill };
