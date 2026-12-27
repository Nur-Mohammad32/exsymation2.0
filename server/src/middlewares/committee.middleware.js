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

// Write access: only the committee's own chairman, while it has one of these statuses.
const chairmanWhile = (statuses) => async (req, res, next) => {
  try {
    const committee = await findCommittee(req);
    if (!isCommitteeChairman(committee, req.user.sub)) {
      throw httpError("Only the Exam Committee Chairman can do this", 403);
    }
    if (!statuses.includes(committee.status)) throw httpError("This committee is closed", 409);
    req.committee = committee;
    return next();
  } catch (err) {
    return next(err);
  }
};

const requireCommitteeChairman = chairmanWhile(["active"]);
// The final document is written after the examination, so "completed" is allowed too.
const requireProceedingsChairman = chairmanWhile(["active", "completed"]);

export { requireCommitteeAccess, requireCommitteeChairman, requireProceedingsChairman };
