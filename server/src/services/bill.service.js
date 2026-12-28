import { BILL_VERSION, dutiesOf, quantityOf } from "../config/billTemplate.js";
import { UNITS } from "../config/duties.js";
import Bill from "../models/bill.model.js";
import CourseAssignment from "../models/courseAssignment.model.js";
import ExamCommittee from "../models/examCommittee.model.js";
import Proceedings from "../models/proceedings.model.js";
import Teacher from "../models/teacher.model.js";
import { httpError, objectId } from "./committeeEligibility.js";
import { getRates } from "./paymentRate.service.js";
import { replacedIds, wasSentTo } from "./proceedings.service.js";

function itemsFor(doc, assignments, teacherId, rates) {
  const rateOf = new Map(rates.map((row) => [row.duty, row]));
  return dutiesOf(doc, assignments, teacherId).map((line) => {
    const { row, label, detail, cells, duty } = line;
    const { unit, rate } = rateOf.get(duty);
    const quantity = quantityOf(unit, line);
    const amount = rate === null || quantity === null ? null : Math.round(quantity * rate * 100) / 100;
    return { row, label, detail, cells, unit: UNITS[unit], quantity, rate, amount };
  });
}

async function generateBill(proceedingsId, teacherId) {
  const doc = await Proceedings.findById(objectId(proceedingsId, "Invalid id")).lean();
  // The same answer whether it does not exist or was not sent to this teacher.
  if (!doc || !wasSentTo(doc, teacherId)) throw httpError("Document not found", 404);
  if ((await replacedIds([doc])).size > 0) {
    throw httpError("A corrected version has replaced this document, so it cannot be billed", 409);
  }
  const { session: batchId } = await ExamCommittee.findById(doc.committee).select("session").lean();
  const chairmanRow = doc.snapshot.members[0];
  const [rates, teacher, chairman, assignments] = await Promise.all([
    getRates(),
    Teacher.findById(teacherId).select("name nameBangla designation address").lean(),
    Teacher.findById(chairmanRow?.teacher).select("name nameBangla").lean(),
    CourseAssignment.find({ session: batchId, semester: doc.semester })
      .populate("course", "course_code course_type")
      .sort({ createdAt: 1 })
      .lean(),
  ]);
  const items = itemsFor(doc, assignments, String(teacherId), rates);
  if (items.length === 0) throw httpError("This document has nothing to bill for you", 409);

  const { batch, session } = doc.snapshot;
  const { semester, version, university, department } = doc;
  const amounts = items.map((item) => item.amount || 0);
  return Bill.findOneAndUpdate(
    { teacher: teacherId, proceedings: doc._id },
    {
      $set: {
        template: BILL_VERSION,
        header: {
          name: teacher.name,
          nameBangla: teacher.nameBangla || "",
          designation: teacher.designation || "",
          address: teacher.address || "",
          chairman: chairman?.nameBangla || chairmanRow?.name || "",
          ...{ batch, session, semester, version, university, department },
        },
        items,
        total: Math.round(amounts.reduce((sum, value) => sum + value, 0) * 100) / 100,
        complete: items.every((item) => item.amount !== null),
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true }
  ).lean();
}

const listBills = (teacherId) => Bill.find({ teacher: teacherId, template: BILL_VERSION }).sort({ updatedAt: -1 }).lean();

async function findOwnBill(id, teacherId) {
  const bill = await Bill.findOne({
    _id: objectId(id, "Invalid id"),
    teacher: teacherId,
    template: BILL_VERSION,
  }).lean();
  if (!bill) throw httpError("Bill not found", 404);
  return bill;
}

export { generateBill, listBills, findOwnBill };
