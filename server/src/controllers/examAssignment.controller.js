import mongoose from "mongoose";

import Teacher from "../models/teacher.model.js";
import { listAssignments, saveAssignment, saveTabulators } from "../services/examAssignment.service.js";
import { writeAudit } from "../utils/audit.js";

const TABULATORS = { path: "tabulator1 tabulator2", select: "name" };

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

async function respond(req, res) {
  const [assignments] = await Promise.all([
    listAssignments(req.committee),
    req.committee.populate(TABULATORS),
  ]);
  return res.json({
    data: {
      assignments,
      tabulators: [req.committee.tabulator1, req.committee.tabulator2].filter(Boolean),
      progress: {
        total: assignments.length,
        complete: assignments.filter((row) => row.complete).length,
      },
    },
  });
}

// GET /api/committees/:id/assignments — every committee member.
async function getAssignments(req, res, next) {
  try {
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

// GET /api/committees/:id/teachers — names the chairman can choose from.
async function listTeachers(req, res, next) {
  try {
    const rows = await Teacher.find({ status: "active" }).sort({ name: 1 }).select("name").lean();
    return res.json({ data: rows });
  } catch (err) {
    return next(err);
  }
}

// PUT /api/committees/:id/assignments/:courseId — committee chairman only.
async function putAssignment(req, res, next) {
  try {
    await saveAssignment(req.committee, req.params.courseId, req.body);
    await audit(req, "assignment.save", { course: req.params.courseId, ...req.body });
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/committees/:id/tabulators — committee chairman only.
async function putTabulators(req, res, next) {
  try {
    await saveTabulators(req.committee, req.body);
    await audit(req, "tabulators.save", req.body);
    return await respond(req, res);
  } catch (err) {
    return next(err);
  }
}

export { getAssignments, listTeachers, putAssignment, putTabulators };
