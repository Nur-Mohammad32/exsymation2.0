import mongoose from "mongoose";

import Proceedings from "../models/proceedings.model.js";
import * as proceedings from "../services/proceedings.service.js";
import { isCommitteeChairman } from "../services/committee.service.js";
import { semestersOf } from "../services/examAssignment.service.js";
import Bill from "../models/bill.model.js";
import Teacher from "../models/teacher.model.js";
import { SECTIONS } from "../config/proceedingsLayout.js";
import { writeAudit } from "../utils/audit.js";

function audit(req, action, entityId, meta) {
  return writeAudit({
    actor: new mongoose.Types.ObjectId(req.user.sub),
    actorType: "teacher",
    action,
    entity: "Proceedings",
    entityId,
    meta,
  });
}

function toItem(doc) {
  const { _id, version, status, publishedAt, snapshot } = doc;
  const { batch, session, semester } = snapshot;
  return { _id, version, status, publishedAt, batch, session, semester };
}

async function shapeSemester(semester, rows, chairman, userId) {
  const open = rows.find((row) => row.status !== "published");
  let current = null;
  if (open && chairman) {
    const { _id, version, status, revision, university, department, vivaCount, recipients } = open;
    current = {
      ...{ _id, version, status, revision, university, department, vivaCount },
      sections: SECTIONS.map((section) => ({ ...section, rows: open.sections[section.key] })),
      problems: await proceedings.problemsOf(open),
      recipients: await Teacher.find({ _id: { $in: recipients } }).sort({ name: 1 }).select("name").lean(),
    };
  }
  return {
    semester,
    // Other members learn only that work is in progress, not the draft itself.
    progress: open?.status || (rows.length > 0 ? "published" : "not started"),
    current,
    // Being on the committee is not enough to see a document that does not name you.
    published: rows
      .filter((row) => row.status === "published" && (chairman || proceedings.wasSentTo(row, userId)))
      .map(toItem),
  };
}

async function respond(req, res, status = 200) {
  const rows = await Proceedings.find({ committee: req.committee._id }).sort({ version: -1 }).lean();
  const chairman = isCommitteeChairman(req.committee, req.user.sub);
  const data = await Promise.all(
    semestersOf(req.committee).map((semester) =>
      shapeSemester(semester, rows.filter((row) => row.semester === semester), chairman, req.user.sub)
    )
  );
  // For choosing people while editing.
  const teachers = chairman
    ? await Teacher.find({ status: "active" }).sort({ name: 1 }).select("name").lean()
    : [];
  return res.status(status).json({ data, teachers });
}

// GET /api/committees/:id/proceedings — every committee member.
async function getProceedings(req, res, next) {
  try {
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

// The rest is for the committee chairman only.
async function generate(req, res, next) {
  try {
    const doc = await proceedings.generate(req.committee, req.body.semester);
    await audit(req, "proceedings.generate", doc._id, { semester: doc.semester, version: doc.version });
    return await respond(req, res, 201);
  } catch (err) {
    return next(err);
  }
}

async function edit(req, res, next) {
  try {
    const doc = await proceedings.edit(req.committee._id, req.params.proceedingsId, req.body);
    await audit(req, "proceedings.edit", doc._id, req.body);
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

async function verify(req, res, next) {
  try {
    const { proceedingsId } = req.params;
    const doc = await proceedings.verify(req.committee._id, proceedingsId, req.body.revision);
    await audit(req, "proceedings.verify", doc._id, { revision: doc.revision });
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

async function publish(req, res, next) {
  try {
    const { proceedingsId } = req.params;
    const { revision } = req.body;
    const doc = await proceedings.publish(req.committee._id, proceedingsId, revision, req.user.sub);
    await audit(req, "proceedings.publish", doc._id, { recipients: doc.recipients.length });
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

// GET /api/proceedings — documents sent to the signed-in teacher, with their bill if they made one.
async function listMine(req, res, next) {
  try {
    const rows = await Proceedings.find({ status: "published", recipients: req.user.sub })
      .sort({ publishedAt: -1 })
      .lean();
    const [bills, replaced] = await Promise.all([
      Bill.find({ teacher: req.user.sub }).select("proceedings").lean(),
      proceedings.replacedIds(rows),
    ]);
    const billOf = new Map(bills.map((bill) => [String(bill.proceedings), bill._id]));
    const data = rows.map((row) => ({
      ...toItem(row),
      bill: billOf.get(String(row._id)) || null,
      replaced: replaced.has(String(row._id)),
    }));
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
}

// GET /api/proceedings/:id/pdf
async function downloadPdf(req, res, next) {
  try {
    const { doc, pdf } = await proceedings.getPdf(req.params.id, req.user.sub);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="proceedings-v${doc.version}.pdf"`,
      "Cache-Control": "private, no-store",
    });
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
}

export { getProceedings, generate, edit, verify, publish, listMine, downloadPdf };
