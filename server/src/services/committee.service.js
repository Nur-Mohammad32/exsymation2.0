import mongoose from "mongoose";

import CourseAssignment from "../models/courseAssignment.model.js";
import DepartmentChairman from "../models/departmentChairman.model.js";
import ExamCommittee from "../models/examCommittee.model.js";
import Routine from "../models/routine.model.js";
import Session from "../models/session.model.js";
import Teacher from "../models/teacher.model.js";
import TeacherCommitteeClaim from "../models/teacherCommitteeClaim.model.js";
import { writeAudit } from "../utils/audit.js";
import logger from "../utils/logger.js";
import {
  assertNeverChairedBatch,
  MEMBER_SLOTS,
  assertOnNoOtherCommittee,
  assertTwoSemesterTerm,
  httpError,
  objectId,
  termOfSemester,
} from "./committeeEligibility.js";
import { notify } from "./notification.service.js";

const DEFAULT_TERM_MS = 30 * 24 * 60 * 60 * 1000;
// A claim whose committee does not exist yet belongs to a request in progress.
const PENDING_CLAIM_MS = 60 * 1000;
const TEACHER_SLOTS = ["chairman", "member1", "member2", "tabulator1", "tabulator2"];

// What each side may do with the status. Nothing is ever deleted.
const DEPARTMENT_TRANSITIONS = {
  active: ["completed", "inactive"],
  completed: ["active", "inactive"],
  inactive: ["active"],
};
const COMMITTEE_CHAIRMAN_TRANSITIONS = {
  active: ["completed", "inactive"],
  completed: ["inactive"],
  inactive: [],
};

const ROLE_NAMES = {
  chairman: "the Exam Committee Chairman",
  member1: "an internal member",
  member2: "an internal member",
  tabulator1: "a tabulator",
  tabulator2: "a tabulator",
};
const STATUS_NEWS = {
  active: "is open again",
  completed: "was marked as completed. Its records stay available to you",
  inactive: "was closed. Its records stay available to you",
};

function idOf(value) {
  return value ? String(value._id || value) : null;
}

async function isDepartmentChairman(teacherId) {
  return Boolean(await DepartmentChairman.exists({ teacher: teacherId, status: "active" }));
}

function isCommitteeChairman(committee, teacherId) {
  return idOf(committee.chairman) === String(teacherId);
}

function isCommitteeMember(committee, teacherId) {
  return TEACHER_SLOTS.some((slot) => idOf(committee[slot]) === String(teacherId));
}

// Matches every committee the teacher belongs to, in any status, so closed
// committees stay readable. Replaced chairmen keep read access too.
function membershipFilter(teacherId) {
  const tid = objectId(teacherId, "Invalid teacher id");
  return {
    $or: [...TEACHER_SLOTS.map((slot) => ({ [slot]: tid })), { "pastChairmen.teacher": tid }],
  };
}

async function assertActiveTeachers(ids) {
  const unique = [...new Set(ids.map(String))];
  const docs = await Teacher.find({ _id: { $in: unique } })
    .select("name status")
    .lean();
  if (docs.length !== unique.length) throw httpError("One or more teachers not found");
  const inactive = docs.find((doc) => doc.status !== "active");
  if (inactive) throw httpError(`${inactive.name} is not an active teacher`);
}

function assertDistinct(ids) {
  const present = ids.filter(Boolean).map(String);
  if (new Set(present).size !== present.length) {
    throw httpError("Each committee position must be held by a different teacher");
  }
}

const TAKEN = "A selected teacher is already being assigned to another active exam committee";

// Returns true when a new claim was made, false when this committee already had it.
async function claimTeacher(teacherId, committee) {
  const existing = await TeacherCommitteeClaim.findOne({ teacher: teacherId }).lean();
  if (existing) {
    if (idOf(existing.committee) === String(committee._id)) return false;
    const holder = existing.committee
      ? await ExamCommittee.findById(existing.committee)
          .select(`status ${MEMBER_SLOTS.join(" ")}`)
          .lean()
      : null;
    const holds = holder?.status === "active" && MEMBER_SLOTS.some((slot) => idOf(holder[slot]) === String(teacherId));
    const pending = !holder && Date.now() - existing.createdAt.getTime() < PENDING_CLAIM_MS;
    if (holds || pending) throw httpError(TAKEN, 409);
    // Left over from a committee that is closed or that the teacher has left.
    await TeacherCommitteeClaim.deleteOne({ _id: existing._id });
  }
  try {
    await TeacherCommitteeClaim.create({
      teacher: teacherId,
      committee: committee._id,
      session: committee.session,
      semester: committee.semester,
      start: committee.start,
      end: committee.end,
    });
    return true;
  } catch (err) {
    if (err.code === 11000) throw httpError(TAKEN, 409);
    throw err;
  }
}

async function releaseTeachers(teacherIds, committeeId) {
  if (teacherIds.length === 0) return;
  await TeacherCommitteeClaim.deleteMany({ teacher: { $in: teacherIds }, committee: committeeId });
}

// Reserves every teacher, saves, and gives back the new reservations if anything fails.
async function saveWithClaims(committee, teacherIds) {
  const claimed = [];
  try {
    for (const id of teacherIds) {
      if (await claimTeacher(id, committee)) claimed.push(id);
    }
    await committee.save();
  } catch (err) {
    await releaseTeachers(claimed, committee._id);
    throw err;
  }
}

// Tells teachers what changed for them: the positions they were given (`slots`), a new status,
// or that they left (`removed`). The change is already saved, so a failure here is only logged.
async function notifyCommittee(committee, actorId, { slots = [], status = null, removed = [] }) {
  try {
    const batch = await Session.findById(committee.session).select("session batch").lean();
    const name = `the exam committee of batch ${batch.batch} (session ${batch.session}), Semesters ${termOfSemester(
      committee.semester,
    ).join(" & ")}`;
    const send = (to, title, body, link) =>
      notify({ from: actorId, to: to.filter((id) => id && String(id) !== String(actorId)), title, body, link });
    const link = `/committees/${committee._id}`;

    for (const role of new Set(slots.map((slot) => ROLE_NAMES[slot]))) {
      const to = slots.filter((slot) => ROLE_NAMES[slot] === role).map((slot) => committee[slot]);
      await send(to, "Exam committee assignment", `You are now ${role} of ${name}.`, link);
    }
    if (status) {
      const to = TEACHER_SLOTS.map((slot) => committee[slot]);
      await send(to, "Exam committee update", `${name[0].toUpperCase()}${name.slice(1)} ${STATUS_NEWS[status]}.`, link);
    }
    await send(removed, "Exam committee update", `You are no longer on ${name}.`, "/committees");
  } catch (err) {
    logger.error({ message: "Committee notification failed", error: err.message });
  }
}

async function assertBatchExists(sessionId) {
  if (!(await Session.exists({ _id: objectId(sessionId, "Invalid batch id") }))) {
    throw httpError("Batch not found", 404);
  }
}

async function createCommittee(input, actorId) {
  const { chairman, member1, member2, external, session, semester } = input;
  const tabulator1 = input.tabulator1 || null;
  const tabulator2 = input.tabulator2 || null;
  const teachers = [chairman, member1, member2, tabulator1, tabulator2];
  assertDistinct(teachers);
  await assertActiveTeachers(teachers.filter(Boolean));
  await assertBatchExists(session);

  const start = new Date(input.start);
  const end = input.end ? new Date(input.end) : new Date(start.getTime() + DEFAULT_TERM_MS);
  if (!(start < end)) throw httpError("Start date must be before the end date");

  await assertNeverChairedBatch(chairman, session);
  await assertOnNoOtherCommittee([chairman, member1, member2]);
  await assertTwoSemesterTerm(session, semester, start, end);

  const committee = new ExamCommittee({
    chairman,
    member1,
    member2,
    tabulator1,
    tabulator2,
    external,
    session,
    semester,
    start,
    end,
    status: "active",
  });
  await saveWithClaims(committee, [chairman, member1, member2]);

  await writeAudit({
    actor: new mongoose.Types.ObjectId(actorId),
    actorType: "teacher",
    action: "committee.create",
    entity: "ExamCommittee",
    entityId: committee._id,
    meta: { semester, session },
  });
  await notifyCommittee(committee, actorId, { slots: TEACHER_SLOTS.filter((slot) => committee[slot]) });
  return committee;
}

async function hasExamData(committee) {
  const filter = {
    session: committee.session,
    semester: { $in: [committee.semester, committee.semester + 1] },
  };
  const [assignment, routine] = await Promise.all([
    // Course teachers alone belong to the batch, not to the committee.
    CourseAssignment.exists({ ...filter, secondExaminer: { $exists: true, $ne: null } }),
    Routine.exists(filter),
  ]);
  return Boolean(assignment || routine);
}

function sameValue(field, current, next) {
  if (field === "external") {
    return ["name", "institution", "phone"].every((key) => (current?.[key] || "") === (next?.[key] || ""));
  }
  if (field === "start" || field === "end") return current.getTime() === new Date(next).getTime();
  return String(current ?? "") === String(next ?? "");
}

// Department chairman only. Covers member changes, replacement of the committee
// chairman, dates and status in one validated step.
async function updateCommittee(committeeId, input, actorId) {
  const doc = await ExamCommittee.findById(objectId(committeeId, "Invalid id"));
  if (!doc) throw httpError("Committee not found", 404);

  const changed = Object.keys(input).filter(
    (field) => input[field] !== undefined && !sameValue(field, doc[field], input[field]),
  );
  const previous = {
    chairman: doc.chairman,
    status: doc.status,
    members: MEMBER_SLOTS.map((slot) => String(doc[slot])),
    teachers: TEACHER_SLOTS.map((slot) => idOf(doc[slot])).filter(Boolean),
  };
  const status = input.status ?? doc.status;
  const movesTerm = changed.includes("session") || changed.includes("semester");
  const newChairman = changed.includes("chairman");
  const reactivating = previous.status !== "active" && status === "active";

  if (status !== previous.status && !DEPARTMENT_TRANSITIONS[previous.status].includes(status)) {
    throw httpError(`A committee cannot go from ${previous.status} to ${status}`, 409);
  }
  if (status !== "active" && changed.some((field) => field !== "status")) {
    throw httpError("Only an active committee can be edited. Set its status to active first.", 409);
  }
  if (movesTerm) {
    if (previous.status !== "active") {
      throw httpError("A closed committee cannot be moved to another batch or semester", 409);
    }
    if (await hasExamData(doc)) {
      throw httpError(
        "This committee already has examiner assignments or routines, so its batch and semesters cannot change",
        409,
      );
    }
  }

  for (const field of changed) doc[field] = input[field];
  const members = MEMBER_SLOTS.map((slot) => String(doc[slot]));
  // Only newcomers are checked, so a committee from before this rule can still be edited.
  const joining =
    status !== "active" ? [] : reactivating ? members : members.filter((id) => !previous.members.includes(id));

  if (status === "active" && (changed.length > 0 || reactivating)) {
    const teachers = TEACHER_SLOTS.map((slot) => doc[slot]);
    assertDistinct(teachers);
    const appointed = reactivating
      ? teachers.filter(Boolean)
      : TEACHER_SLOTS.filter((slot) => changed.includes(slot) && doc[slot]).map((slot) => doc[slot]);
    await assertActiveTeachers(appointed);
    if (changed.includes("session")) await assertBatchExists(doc.session);
    if (!(doc.start < doc.end)) throw httpError("Start date must be before the end date");

    // A replaced chairman is in this committee's own history, so it is checked too.
    if (newChairman) await assertNeverChairedBatch(doc.chairman, doc.session);
    else if (changed.includes("session")) {
      await assertNeverChairedBatch(doc.chairman, doc.session, doc._id);
    }
    await assertOnNoOtherCommittee(joining, doc._id);
    if (movesTerm || reactivating || changed.includes("start") || changed.includes("end")) {
      await assertTwoSemesterTerm(doc.session, doc.semester, doc.start, doc.end, doc._id);
    }
  }

  if (newChairman) doc.pastChairmen.push({ teacher: previous.chairman, replacedAt: new Date() });

  await saveWithClaims(doc, joining);
  const leaving = status === "active" ? previous.members.filter((id) => !members.includes(id)) : previous.members;
  await releaseTeachers(leaving, doc._id);

  await writeAudit({
    actor: new mongoose.Types.ObjectId(actorId),
    actorType: "teacher",
    action: "committee.update",
    entity: "ExamCommittee",
    entityId: doc._id,
    meta: {
      updated: changed,
      ...(newChairman ? { previousChairman: String(previous.chairman), chairman: String(doc.chairman) } : {}),
      ...(status !== previous.status ? { from: previous.status, to: status } : {}),
    },
  });
  await notifyCommittee(doc, actorId, {
    slots: TEACHER_SLOTS.filter((slot) => changed.includes(slot) && doc[slot]),
    status: status !== previous.status ? status : null,
    removed: previous.teachers.filter((id) => !isCommitteeMember(doc, id)),
  });
  return doc;
}

// Department chairman, or the committee's own chairman (who can only move forward).
async function changeCommitteeStatus(committeeId, status, actorId) {
  const doc = await ExamCommittee.findById(objectId(committeeId, "Invalid id"));
  if (!doc) throw httpError("Committee not found", 404);

  if (await isDepartmentChairman(actorId)) {
    return doc.status === status ? doc : updateCommittee(doc._id, { status }, actorId);
  }
  if (!isCommitteeChairman(doc, actorId)) throw httpError("Forbidden", 403);
  if (doc.status === status) return doc;
  if (!COMMITTEE_CHAIRMAN_TRANSITIONS[doc.status].includes(status)) {
    throw httpError(`You cannot change this committee from ${doc.status} to ${status}`, 409);
  }

  const from = doc.status;
  doc.status = status;
  await doc.save();
  await releaseTeachers(
    MEMBER_SLOTS.map((slot) => doc[slot]),
    doc._id,
  );
  await writeAudit({
    actor: new mongoose.Types.ObjectId(actorId),
    actorType: "teacher",
    action: "committee.status",
    entity: "ExamCommittee",
    entityId: doc._id,
    meta: { from, to: status },
  });
  await notifyCommittee(doc, actorId, { status });
  return doc;
}

export {
  assertActiveTeachers,
  assertDistinct,
  TEACHER_SLOTS,
  createCommittee,
  updateCommittee,
  changeCommitteeStatus,
  isDepartmentChairman,
  isCommitteeChairman,
  isCommitteeMember,
  membershipFilter,
  notifyCommittee,
};
