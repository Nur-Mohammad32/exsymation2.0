import mongoose from "mongoose";

import ExamCommittee from "../models/examCommittee.model.js";
import Teacher from "../models/teacher.model.js";
import DepartmentChairman from "../models/departmentChairman.model.js";
import * as committees from "../services/committee.service.js";
import {
  MAX_SEMESTER,
  httpError,
  listEligibleChairmen as getChairmenForBatch,
  termStart,
} from "../services/committeeEligibility.js";
import { writeAudit } from "../utils/audit.js";

const STATUSES = ["active", "completed", "inactive"];
const PEOPLE = [
  { path: "chairman member1 member2 tabulator1 tabulator2", select: "name email" },
  { path: "session", select: "session batch" },
];

// Tells the client which actions to offer. Every action is checked again on the server.
function withPermissions(committee, teacherId, departmentChairman) {
  const row = typeof committee.toObject === "function" ? committee.toObject() : committee;
  const isChairman = committees.isCommitteeChairman(row, teacherId);
  return {
    ...row,
    permissions: {
      isCommitteeChairman: isChairman,
      canManageExam: isChairman && row.status === "active",
      canManageCommittee: departmentChairman,
    },
  };
}

// POST /api/committees — chairman only (route uses requireChairmanStrict).
async function createCommittee(req, res, next) {
  try {
    const doc = await committees.createCommittee(req.body, req.user.sub);
    return res.status(201).json({ data: doc });
  } catch (err) {
    return next(err);
  }
}

// GET /api/committees/eligible-chairmen?session=<batchId>&committee=<id being edited, optional>
async function listEligibleChairmen(req, res, next) {
  try {
    const result = await getChairmenForBatch(req.query.session, req.query.committee || null);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

// GET /api/committees — chairman sees all; others see every committee they belong
// to, including closed ones. ?mine=true limits the chairman to their own.
async function listCommittees(req, res, next) {
  try {
    const isChairman = await committees.isDepartmentChairman(req.user.sub);
    const filter =
      isChairman && req.query.mine !== "true" ? {} : committees.membershipFilter(req.user.sub);

    if (req.query.session !== undefined) {
      if (!mongoose.isValidObjectId(req.query.session)) {
        const err = new Error("Invalid session id");
        err.status = 400;
        return next(err);
      }
      filter.session = new mongoose.Types.ObjectId(req.query.session);
    }

    if (req.query.semester !== undefined) {
      const semester = Number(req.query.semester);
      if (!Number.isInteger(semester) || semester < 1 || semester > MAX_SEMESTER) {
        const err = new Error("Invalid semester");
        err.status = 400;
        return next(err);
      }
      const start = termStart(semester);
      filter.semester = start !== null ? { $in: [start, start + 1] } : semester;
    }

    if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

    const rows = await ExamCommittee.find(filter)
      .sort({ createdAt: -1 })
      .populate(PEOPLE)
      .lean();
    return res.json({
      data: rows.map((row) => withPermissions(row, req.user.sub, isChairman)),
    });
  } catch (err) {
    return next(err);
  }
}

// Chairman handover in ONE transaction: deactivate old, create new.
async function changeChairman(req, res, next) {
  const session = await mongoose.startSession();
  try {
    const { newTeacherId } = req.body;
    const teacher = await Teacher.findById(newTeacherId).select("_id status").lean();
    if (!teacher || teacher.status !== "active") {
      const err = new Error("New chairman must be an active teacher");
      err.status = 400;
      throw err;
    }

    let result;
    await session.withTransaction(async () => {
      const current = await DepartmentChairman.findOne({ status: "active" }).session(session);
      if (current) {
        current.status = "inactive";
        current.endDate = new Date();
        await current.save({ session });
      }
      const created = await DepartmentChairman.create(
        [{ teacher: newTeacherId, status: "active", startDate: new Date() }],
        { session }
      );
      result = created[0];

      await writeAudit({
        actor: new mongoose.Types.ObjectId(req.user.sub),
        actorType: req.user.type === "admin" ? "admin" : "teacher",
        action: "chairman.change",
        entity: "DepartmentChairman",
        entityId: result._id,
        meta: { previous: current?._id, next: newTeacherId },
      });
    });

    return res.status(201).json({ data: result });
  } catch (err) {
    return next(err);
  } finally {
    await session.endSession();
  }
}

// GET /api/admin/chairmen/current — admin only. Read-only: who is active now.
async function getCurrentChairman(req, res, next) {
  try {
    const current = await DepartmentChairman.findOne({ status: "active" })
      .populate("teacher", "name email phone status")
      .lean();
    if (!current || !current.teacher) return res.json({ data: null });
    return res.json({
      data: {
        id: String(current._id),
        teacher: {
          id: String(current.teacher._id),
          name: current.teacher.name,
          email: current.teacher.email,
          phone: current.teacher.phone,
          status: current.teacher.status,
        },
        startDate: current.startDate,
      },
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/committees/:id — department chairman, or anyone on that committee.
async function getCommittee(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw httpError("Invalid id");

    const doc = await ExamCommittee.findById(id).populate(PEOPLE).lean();
    if (!doc) throw httpError("Committee not found", 404);

    const isChairman = await committees.isDepartmentChairman(req.user.sub);
    const wasChairman = (doc.pastChairmen || []).some(
      (past) => String(past.teacher) === String(req.user.sub)
    );
    if (!isChairman && !wasChairman && !committees.isCommitteeMember(doc, req.user.sub)) {
      throw httpError("Forbidden", 403);
    }
    return res.json({ data: withPermissions(doc, req.user.sub, isChairman) });
  } catch (err) {
    return next(err);
  }
}

// PATCH /api/committees/:id — chairman only. Partial update, re-validated.
async function updateCommittee(req, res, next) {
  try {
    const doc = await committees.updateCommittee(req.params.id, req.body, req.user.sub);
    await doc.populate(PEOPLE);
    return res.json({ data: withPermissions(doc, req.user.sub, true) });
  } catch (err) {
    return next(err);
  }
}

// PATCH /api/committees/:id/status — department chairman or the committee's own chairman.
async function updateCommitteeStatus(req, res, next) {
  try {
    const { id } = req.params;
    const doc = await committees.changeCommitteeStatus(id, req.body.status, req.user.sub);
    await doc.populate(PEOPLE);
    const isChairman = await committees.isDepartmentChairman(req.user.sub);
    return res.json({ data: withPermissions(doc, req.user.sub, isChairman) });
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/committees/:id — chairman only. Soft-deactivate, never delete.
async function deactivateCommittee(req, res, next) {
  try {
    const doc = await committees.changeCommitteeStatus(req.params.id, "inactive", req.user.sub);
    await doc.populate(PEOPLE);
    return res.json({ data: withPermissions(doc, req.user.sub, true) });
  } catch (err) {
    return next(err);
  }
}

export {
  createCommittee,
  listCommittees,
  listEligibleChairmen,
  getCommittee,
  updateCommittee,
  updateCommitteeStatus,
  deactivateCommittee,
  changeChairman,
  getCurrentChairman,
};
