import mongoose from "mongoose";

import {
  deleteRoutine,
  listInvigilators,
  listRoutines,
  publishRoutines,
  saveRoutine,
} from "../services/routine.service.js";
import { notify } from "../services/notification.service.js";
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
    const doc = await saveRoutine(req.committee, { ...req.body, kind });
    await audit(req, "routine.create", { routine: String(doc._id), kind });
    return await respond(req, res, kind, 201);
  } catch (err) {
    return next(err);
  }
}

async function putRoutine(req, res, next) {
  try {
    const doc = await saveRoutine(req.committee, req.body, req.params.routineId);
    await audit(req, "routine.update", { routine: String(doc._id), ...req.body });
    return await respond(req, res, doc.kind);
  } catch (err) {
    return next(err);
  }
}

async function removeRoutine(req, res, next) {
  try {
    const doc = await deleteRoutine(req.committee, req.params.routineId);
    await audit(req, "routine.delete", { routine: doc.toObject() });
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
      body: `A ${kind} examination routine was published and you are one of its invigilators. Current responsibilities lists the dates and times.`,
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

export { getRoutines, postRoutine, putRoutine, removeRoutine, publish, invigilators };
