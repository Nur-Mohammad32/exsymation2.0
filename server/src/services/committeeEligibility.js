import mongoose from "mongoose";

import ExamCommittee from "../models/examCommittee.model.js";
import Teacher from "../models/teacher.model.js";
import { endOfDayInTZ } from "../utils/timezone.js";

// Each committee serves a fixed two-semester term: (1,2), (3,4), (5,6), (7,8), (9,10).
// `semester` stores the first semester of that term.
const SEMESTER_TERMS = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
  [9, 10],
];
const START_SEMESTERS = SEMESTER_TERMS.map(([start]) => start);
const MAX_SEMESTER = 10;
const MAX_START_SEMESTER = START_SEMESTERS[START_SEMESTERS.length - 1];

function termOfSemester(semester) {
  return SEMESTER_TERMS.find(([start, end]) => semester >= start && semester <= end) || null;
}

function termStart(semester) {
  return termOfSemester(semester)?.[0] ?? null;
}

// Stored starting semesters of committees that would overlap the given term.
function overlappingTermStarts(start) {
  return [start - 1, start, start + 1].filter((value) => value >= 1 && value <= MAX_SEMESTER);
}

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function objectId(value, message) {
  if (!mongoose.isValidObjectId(value)) throw httpError(message);
  return new mongoose.Types.ObjectId(value);
}

// Eligible exam committee chairmen for a batch: active teachers who have not
// already chaired a committee for that batch (regardless of committee status).
async function listEligibleChairmen(sessionId, excludeCommitteeId = null) {
  const batchId = objectId(sessionId, "Invalid batch id");
  const filter = { session: batchId };
  if (excludeCommitteeId) filter._id = { $ne: objectId(excludeCommitteeId, "Invalid committee id") };

  const committeeChairmen = await ExamCommittee.find(filter).select("chairman").lean();
  const used = new Set(committeeChairmen.map((c) => String(c.chairman)));
  const teachers = await Teacher.find({ status: "active" })
    .sort({ name: 1 })
    .select("name email")
    .lean();

  const eligible = [];
  const unavailable = [];
  for (const teacher of teachers) {
    const id = String(teacher._id);
    const item = { id, name: teacher.name, email: teacher.email };
    if (used.has(id)) {
      unavailable.push({
        ...item,
        reason: "Already served as Exam Committee Chairman for this batch",
      });
    } else {
      eligible.push(item);
    }
  }
  return { eligible, unavailable };
}

async function assertEligibleChairman(chairmanId, sessionId, excludeCommitteeId = null) {
  const filter = {
    chairman: objectId(chairmanId, "Invalid chairman id"),
    session: objectId(sessionId, "Invalid batch id"),
  };
  if (excludeCommitteeId) filter._id = { $ne: objectId(excludeCommitteeId, "Invalid committee id") };

  const previous = await ExamCommittee.findOne(filter).select("_id").lean();
  if (previous) {
    throw httpError(
      "This teacher has already served as Exam Committee Chairman for this batch",
      409
    );
  }
}

// A committee covers one fixed two-semester term (1 & 2, 3 & 4, ..., 9 & 10).
async function assertTwoSemesterTerm(sessionId, semester, startDate, endDate, excludeCommitteeId = null) {
  if (!START_SEMESTERS.includes(semester)) {
    throw httpError("Select a semester term: 1 & 2, 3 & 4, 5 & 6, 7 & 8, or 9 & 10");
  }
  const filter = {
    session: objectId(sessionId, "Invalid batch id"),
    semester: { $in: overlappingTermStarts(semester) },
    status: "active",
    start: { $lte: endOfDayInTZ(endDate) },
    end: { $gte: startDate },
  };
  if (excludeCommitteeId) filter._id = { $ne: objectId(excludeCommitteeId, "Invalid committee id") };

  const overlap = await ExamCommittee.findOne(filter).select("semester").lean();
  if (overlap) {
    throw httpError(
      `Overlapping active committee for this batch in Semesters ${semester} & ${semester + 1}`,
      409
    );
  }
}

export {
  SEMESTER_TERMS,
  START_SEMESTERS,
  MAX_SEMESTER,
  MAX_START_SEMESTER,
  termOfSemester,
  termStart,
  overlappingTermStarts,
  listEligibleChairmen,
  assertEligibleChairman,
  assertTwoSemesterTerm,
};
