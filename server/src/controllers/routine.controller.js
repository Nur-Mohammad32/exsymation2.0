import mongoose from "mongoose";

import {
  deleteRoutine,
  getRoutineCopy,
  listInvigilators,
  listRoutines,
  publishRoutines,
  saveRoutine,
} from "../services/routine.service.js";
import { notify } from "../services/notification.service.js";
import { renderRoutine } from "../services/routinePdf.js";
import { writeAudit } from "../utils/audit.js";

function audit(req, action, meta) {
  return writeAudit({
    actor: new mongoose.Types.ObjectId(req.user.sub),
    actorType: "teacher",
    action,
    entity: "ExamCommittee",
    entityId: req.committee._id,
    meta,
  });
}

async function respond(req, res, kind, status = 200) {
  return res.status(status).json({ data: await listRoutines(req.committee, kind) });
}

const ids = (invigilators) => invigilators.map(String);
const fingerprint = (exam) =>
  JSON.stringify([String(exam.course), +exam.startsAt, +exam.endsAt, ids(exam.invigilators).sort()]);

// A published exam changed (or was deleted, without `doc`), so the copies its invigilators read changed too.
async function notifyChange(req, previous, doc = null) {
  if (previous.status === "draft" || (doc && fingerprint(previous) === fingerprint(doc))) return;
  const { kind } = previous;
  const current = doc ? ids(doc.invigilators) : [];
  const send = (to, title, body) => notify({ from: req.user.sub, to, title, body, link: "/teacher" });
  await send(
    current,
    `Changed ${kind} invigilation duties`,
    `A ${kind} exam you invigilate was added or changed. Your Invigilator Copy of the routine is up to date under Current responsibilities.`,
  );
  await send(
    ids(previous.invigilators).filter((id) => !current.includes(id)),
    `Removed ${kind} invigilation duty`,
    `You no longer invigilate one of the ${kind} exams. Current responsibilities lists your remaining duties.`,
  );
}

// GET /api/committees/:id/routines/:kind — every committee member.
async function getRoutines(req, res, next) {
  try {
    return await respond(req, res, req.params.kind);
  } catch (err) {
    return next(err);
  }
}

// Everything below is for the committee chairman only.
async function postRoutine(req, res, next) {
  try {
    const { kind } = req.params;
    const { doc } = await saveRoutine(req.committee, { ...req.body, kind });
    await audit(req, "routine.create", { routine: String(doc._id), kind });
    return await respond(req, res, kind, 201);
  } catch (err) {
    return next(err);
  }
}

async function putRoutine(req, res, next) {
  try {
    const { doc, previous } = await saveRoutine(req.committee, req.body, req.params.routineId);
    await audit(req, "routine.update", { routine: String(doc._id), ...req.body });
    await notifyChange(req, previous, doc);
    return await respond(req, res, doc.kind);
  } catch (err) {
    return next(err);
  }
}

async function removeRoutine(req, res, next) {
  try {
    const doc = await deleteRoutine(req.committee, req.params.routineId);
    await audit(req, "routine.delete", { routine: doc.toObject() });
    await notifyChange(req, doc);
    return await respond(req, res, doc.kind);
  } catch (err) {
    return next(err);
  }
}

async function publish(req, res, next) {
  try {
    const { kind } = req.params;
    const drafts = await publishRoutines(req.committee, kind);
    await audit(req, "routine.publish", { kind, count: drafts.length });
    await notify({
      from: req.user.sub,
      to: drafts.flatMap((draft) => draft.invigilators),
      title: `New ${kind} invigilation duties`,
      body: `A ${kind} examination routine was published and you are one of its invigilators. Your duties and the Invigilator Copy (PDF) are under Current responsibilities.`,
      link: "/teacher",
    });
    return await respond(req, res, kind);
  } catch (err) {
    return next(err);
  }
}

// POST because the period is a body; it changes nothing.
async function invigilators(req, res, next) {
  try {
    return res.json({ data: await listInvigilators(req.body) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/routines/:session/:semester/:kind/:copy — PDF.
async function downloadCopy(req, res, next) {
  try {
    const { session, semester, kind, copy } = req.params;
    const routine = await getRoutineCopy({ session, semester: Number(semester), kind }, req.user.sub);
    const pdf = await renderRoutine({ ...routine, copy });
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${kind}-routine-${copy}.pdf"`,
      "Cache-Control": "private, no-store",
    });
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
}

export { downloadCopy, getRoutines, postRoutine, putRoutine, removeRoutine, publish, invigilators };
