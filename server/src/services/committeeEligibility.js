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

const ALREADY_CHAIRED = "Already served as Exam Committee Chairman for this batch";
const CHAIRS_ANOTHER = "Currently Exam Committee Chairman of another active committee";

// Every teacher who chairs, or was replaced as chairman of, a committee for the batch.
function chairedBatchFilter(teacherId, batchId) {
  return {
    session: batchId,
    $or: [{ chairman: teacherId }, { "pastChairmen.teacher": teacherId }],
  };
}

// Eligible exam committee chairmen for a batch: active teachers who have never
// chaired this batch and do not chair another active committee.
async function listEligibleChairmen(sessionId) {
  const batchId = objectId(sessionId, "Invalid batch id");
  const [batchCommittees, activeCommittees, teachers] = await Promise.all([
    ExamCommittee.find({ session: batchId }).select("chairman pastChairmen").lean(),
    ExamCommittee.find({ status: "active" }).select("chairman").lean(),
    Teacher.find({ status: "active" }).sort({ name: 1 }).select("name email").lean(),
  ]);
  const served = new Set(
    batchCommittees.flatMap((c) => [
      String(c.chairman),
      ...(c.pastChairmen || []).map((past) => String(past.teacher)),
    ])
  );
  const chairing = new Set(activeCommittees.map((c) => String(c.chairman)));

  const eligible = [];
  const unavailable = [];
  for (const teacher of teachers) {
    const id = String(teacher._id);
    const item = { id, name: teacher.name, email: teacher.email };
    if (served.has(id)) unavailable.push({ ...item, reason: ALREADY_CHAIRED });
    else if (chairing.has(id)) unavailable.push({ ...item, reason: CHAIRS_ANOTHER });
    else eligible.push(item);
  }
  return { eligible, unavailable };
}

// For a newly appointed chairman. Do not call it for a chairman who is staying.
async function assertNeverChairedBatch(chairmanId, sessionId, excludeCommitteeId = null) {
  const filter = chairedBatchFilter(
    objectId(chairmanId, "Invalid chairman id"),
    objectId(sessionId, "Invalid batch id")
  );
  if (excludeCommitteeId) filter._id = { $ne: objectId(excludeCommitteeId, "Invalid committee id") };
  if (await ExamCommittee.exists(filter)) {
    throw httpError(
      "This teacher has already served as Exam Committee Chairman for this batch",
      409
    );
  }
}

// One active chairmanship at a time, whatever the batch.
async function assertNotChairingElsewhere(chairmanId, excludeCommitteeId = null) {
  const filter = { chairman: objectId(chairmanId, "Invalid chairman id"), status: "active" };
  if (excludeCommitteeId) filter._id = { $ne: objectId(excludeCommitteeId, "Invalid committee id") };
  const other = await ExamCommittee.findOne(filter).populate("session", "batch").lean();
  if (other) {
    throw httpError(
      `This teacher is already Exam Committee Chairman of an active committee (${other.session?.batch || "another batch"}, Semesters ${other.semester} & ${other.semester + 1}). Close that committee first.`,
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
  assertNeverChairedBatch,
  assertNotChairingElsewhere,
  httpError,
  objectId,
  assertTwoSemesterTerm,
};
