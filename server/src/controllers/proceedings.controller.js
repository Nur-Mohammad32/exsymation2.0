import mongoose from "mongoose";

import Proceedings from "../models/proceedings.model.js";
import * as proceedings from "../services/proceedings.service.js";
import { isCommitteeChairman } from "../services/committee.service.js";
import { httpError } from "../services/committeeEligibility.js";
import { DUTIES, UNITS } from "../config/duties.js";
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

async function respond(req, res, status = 200) {
  const rows = await Proceedings.find({ committee: req.committee._id }).sort({ version: -1 }).lean();
  const open = rows.find((row) => row.status !== "published");
  const chairman = isCommitteeChairman(req.committee, req.user.sub);
  let current = null;
  if (open && chairman) {
    const { _id, version, status: state, revision, university, department, remarks } = open;
    current = {
      ...{ _id, version, status: state, revision, university, department, remarks },
      lines: open.lines.map((line) => ({
        ...line,
        label: DUTIES[line.duty].label,
        unitLabel: UNITS[line.unit],
      })),
      problems: await proceedings.problemsOf(open),
    };
  }
  return res.status(status).json({
    data: {
      // Other members learn only that work is in progress, not the draft itself.
      progress: open?.status || (rows.length > 0 ? "published" : "not started"),
      current,
      published: rows.filter((row) => row.status === "published").map(toItem),
    },
  });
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
    const doc = await proceedings.generate(req.committee._id);
    await audit(req, "proceedings.generate", doc._id, { version: doc.version });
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

// GET /api/proceedings — published documents that name the signed-in teacher.
async function listMine(req, res, next) {
  try {
    const rows = await Proceedings.find({ status: "published", recipients: req.user.sub })
      .sort({ publishedAt: -1 })
      .lean();
    return res.json({ data: rows.map(toItem) });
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

// GET and PUT /api/remunerations/rates — department chairman only.
async function getRates(req, res, next) {
  try {
    return res.json({ data: await proceedings.getRates() });
  } catch (err) {
    return next(err);
  }
}

async function putRates(req, res, next) {
  try {
    const wrong = req.body.rates.find((row) => !DUTIES[row.duty].units.includes(row.unit));
    if (wrong) throw httpError(`${DUTIES[wrong.duty].label} cannot be paid ${UNITS[wrong.unit]}`);
    const data = await proceedings.saveRates(req.body.rates);
    await audit(req, "rates.save", undefined, req.body);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
}

export { getProceedings, generate, edit, verify, publish, listMine, downloadPdf, getRates, putRates };
