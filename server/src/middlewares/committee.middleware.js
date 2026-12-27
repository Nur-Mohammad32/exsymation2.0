import ExamCommittee from "../models/examCommittee.model.js";
import {
  isCommitteeChairman,
  isCommitteeMember,
  isDepartmentChairman,
} from "../services/committee.service.js";
import { httpError, objectId } from "../services/committeeEligibility.js";

async function findCommittee(req) {
  const committee = await ExamCommittee.findById(objectId(req.params.id, "Invalid id"));
  if (!committee) throw httpError("Committee not found", 404);
  return committee;
}

// Read access: anyone on the committee, a former chairman of it, or the department chairman.
async function requireCommitteeAccess(req, res, next) {
  try {
    const committee = await findCommittee(req);
    const tid = req.user.sub;
    const allowed =
      isCommitteeMember(committee, tid) ||
      committee.pastChairmen.some((past) => String(past.teacher) === String(tid)) ||
      (await isDepartmentChairman(tid));
    if (!allowed) throw httpError("Forbidden", 403);
    req.committee = committee;
    return next();
  } catch (err) {
    return next(err);
  }
}

// Write access: only the committee's own chairman, and only while it is active.
async function requireCommitteeChairman(req, res, next) {
  try {
    const committee = await findCommittee(req);
    if (!isCommitteeChairman(committee, req.user.sub)) {
      throw httpError("Only the Exam Committee Chairman can do this", 403);
    }
    if (committee.status !== "active") throw httpError("This committee is closed", 409);
    req.committee = committee;
    return next();
  } catch (err) {
    return next(err);
  }
}

export { requireCommitteeAccess, requireCommitteeChairman };
