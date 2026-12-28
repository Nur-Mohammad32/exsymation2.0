import mongoose from "mongoose";

import Teacher from "../models/teacher.model.js";
import Session from "../models/session.model.js";
import CourseAssignment from "../models/courseAssignment.model.js";
import ExamCommittee from "../models/examCommittee.model.js";
import Routine, { PUBLISHED } from "../models/routine.model.js";
import DepartmentChairman from "../models/departmentChairman.model.js";
import { termStart } from "../services/committeeEligibility.js";
import { getRoles } from "../services/roles.service.js";
import { writeAudit } from "../utils/audit.js";
import { decrypt } from "../utils/crypto.util.js";
import { maskNid } from "../utils/mask.js";
import { cleanObject } from "../utils/sanitize.js";

const COMMITTEE_SLOTS = [
  ["chairman", "Chairman"],
  ["member1", "Member 1"],
  ["member2", "Member 2"],
  ["tabulator1", "Tabulator 1"],
  ["tabulator2", "Tabulator 2"],
];

function teacherIdOf(value) {
  if (!value) return null;
  return String(value._id || value);
}

function examinerRole(assignment, teacherId) {
  const id = String(teacherId);
  if ((assignment.firstExaminers || []).some((value) => teacherIdOf(value) === id)) {
    return "First examiner";
  }
  if (teacherIdOf(assignment.secondExaminer) === id) return "Second examiner";
  if (teacherIdOf(assignment.thirdExaminer?.teacher) === id) return "Third examiner";
  return "Examiner";
}

function committeeRole(committee, teacherId) {
  const id = String(teacherId);
  for (const [slot, label] of COMMITTEE_SLOTS) {
    if (teacherIdOf(committee[slot]) === id) return label;
  }
  return "Member";
}

function courseOf(course) {
  if (!course) return null;
  return {
    id: String(course._id || course),
    course_code: course.course_code || null,
    course_name: course.course_name || null,
    course_type: course.course_type || null,
    course_credit: course.course_credit ?? null,
  };
}

function sessionOf(session) {
  if (!session) return { id: null, session: null, batch: null, current_semester: null };
  return {
    id: String(session._id || session),
    session: session.session || null,
    batch: session.batch || null,
    current_semester: session.current_semester ?? null,
  };
}

function maskStoredNid(teacher) {
  if (!teacher?.nid) return null;
  try {
    return maskNid(decrypt(teacher.nid));
  } catch {
    return null;
  }
}

async function shapeProfile(teacher) {
  const roles = await getRoles(teacher._id);
  return {
    id: String(teacher._id),
    name: teacher.name,
    email: teacher.email,
    nameBangla: teacher.nameBangla || null,
    designation: teacher.designation || null,
    phone: teacher.phone || null,
    photo: teacher.photo || null,
    status: teacher.status,
    nidMasked: maskStoredNid(teacher),
    roles,
    mustChangePassword: Boolean(teacher.mustChangePassword),
    createdAt: teacher.createdAt,
  };
}

// GET /api/me/profile — the signed-in teacher's own record.
async function getProfile(req, res, next) {
  try {
    const teacher = await Teacher.findById(req.user.sub).select(
      "+nid name nameBangla designation email phone photo status mustChangePassword createdAt",
    );
    if (!teacher || teacher.status !== "active") {
      const err = new Error("Unauthorized");
      err.status = 401;
      return next(err);
    }
    return res.json({ data: await shapeProfile(teacher) });
  } catch (err) {
    return next(err);
  }
}

// PATCH /api/me/profile — update editable details only.
// Email changes go through the verified request/confirm flow.
async function updateProfile(req, res, next) {
  try {
    const teacher = await Teacher.findById(req.user.sub).select("+nid");
    if (!teacher || teacher.status !== "active") {
      const err = new Error("Unauthorized");
      err.status = 401;
      return next(err);
    }

    const body = cleanObject(req.body);
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
    const updated = [];

    if (has("name")) {
      teacher.name = body.name;
      updated.push("name");
    }
    for (const key of ["nameBangla", "designation"]) {
      if (!has(key)) continue;
      teacher[key] = body[key] || null;
      updated.push(key);
    }
    if (has("phone")) {
      teacher.phone = body.phone || null;
      updated.push("phone");
    }
    if (has("photo")) {
      teacher.photo = body.photo || null;
      updated.push("photo");
    }

    await teacher.save();
    await writeAudit({
      actor: new mongoose.Types.ObjectId(req.user.sub),
      actorType: "teacher",
      action: "profile.update",
      entity: "Teacher",
      entityId: teacher._id,
      meta: { updated },
    });

    return res.json({ data: await shapeProfile(teacher) });
  } catch (err) {
    return next(err);
  }
}

const isCourseTeacher = (assignment, tid) =>
  (assignment.firstExaminers || []).some((value) => teacherIdOf(value) === String(tid));

// Every course assignment of the teacher, marked by what is already over:
// - teachingOver: the batch has left the semester, or its examination is completed.
// - examOver: the same, but an exam committee that is still active keeps the duty open.
// A batch that is no longer active is over in both ways.
async function myAssignments(tid) {
  const rows = await CourseAssignment.find({
    $or: [{ firstExaminers: tid }, { secondExaminer: tid }, { "thirdExaminer.teacher": tid }],
  })
    .populate("course", "course_code course_name course_type course_credit")
    .populate("session", "session batch current_semester status")
    .sort({ semester: 1, createdAt: 1 })
    .lean();
  const known = rows.filter((row) => row.course && row.session);
  if (known.length === 0) return [];

  const committees = await ExamCommittee.find({ session: { $in: known.map((row) => row.session._id) } })
    .select("session semester status")
    .lean();

  return known.map((row) => {
    const start = termStart(row.semester);
    const has = (status) =>
      committees.some(
        (committee) =>
          committee.status === status &&
          String(committee.session) === String(row.session._id) &&
          (committee.semester === start || committee.semester === start + 1),
      );
    const closedBatch = row.session.status !== "active";
    const semesterPassed = row.semester < row.session.current_semester;
    const examOpen = has("active");
    const examCompleted = has("completed") && !examOpen;
    return {
      ...row,
      teachingOver: closedBatch || semesterPassed || examCompleted,
      examOver: closedBatch || examCompleted || (semesterPassed && !examOpen),
    };
  });
}

// GET /api/me/profile/courses — the courses the teacher teaches now, grouped by batch.
// The admin records who teaches a course; that teacher is also its first examiner.
async function getCurrentCourses(req, res, next) {
  try {
    const tid = new mongoose.Types.ObjectId(req.user.sub);
    const rows = (await myAssignments(tid)).filter((row) => isCourseTeacher(row, tid) && !row.teachingOver);

    const grouped = new Map();
    let totalCredits = 0;
    for (const row of rows) {
      const session = sessionOf(row.session);
      if (!grouped.has(session.id)) grouped.set(session.id, { ...session, courses: [], totalCredits: 0 });
      const group = grouped.get(session.id);
      const course = courseOf(row.course);
      const credit = Number(course.course_credit) || 0;
      group.courses.push({ ...course, semester: row.semester });
      group.totalCredits += credit;
      totalCredits += credit;
    }

    return res.json({ count: rows.length, totalCredits, sessions: [...grouped.values()] });
  } catch (err) {
    return next(err);
  }
}

// GET /api/me/profile/history — earlier courses and examiner duties, newest session first.
async function getTeachingHistory(req, res, next) {
  try {
    const tid = new mongoose.Types.ObjectId(req.user.sub);
    const rows = (await myAssignments(tid)).filter((row) =>
      isCourseTeacher(row, tid) ? row.teachingOver : row.examOver,
    );
    const data = rows
      .map((row) => ({
        id: String(row._id),
        role: isCourseTeacher(row, tid) ? "Course teacher" : examinerRole(row, tid),
        course: courseOf(row.course),
        session: sessionOf(row.session),
        semester: row.semester,
      }))
      .sort(
        (a, b) =>
          b.session.session.localeCompare(a.session.session, undefined, { numeric: true }) || b.semester - a.semester,
      );
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
}

// GET /api/me/profile/duties — examiner roles, committee memberships,
// invigilation, and other current responsibilities.
async function getCurrentDuties(req, res, next) {
  try {
    const tid = new mongoose.Types.ObjectId(req.user.sub);
    const sessions = await Session.find({ status: "active" }).select("_id").lean();
    const sessionIds = sessions.map((session) => session._id);

    // Like the committee chairman role, a membership lasts until the committee is closed.
    const committeeMatch = {
      status: "active",
      $or: COMMITTEE_SLOTS.map(([slot]) => ({ [slot]: tid })),
    };

    const [committees, assignments, routines, chairmanship] = await Promise.all([
      ExamCommittee.find(committeeMatch)
        .populate("chairman member1 member2 tabulator1 tabulator2", "name")
        .populate("session", "session batch")
        .sort({ start: -1 })
        .lean(),
      myAssignments(tid),
      sessionIds.length
        ? Routine.find({ ...PUBLISHED, session: { $in: sessionIds }, invigilators: tid })
            .populate("course", "course_code course_name")
            .populate("session", "session batch")
            .sort({ date: 1, time: 1 })
            .lean()
        : [],
      DepartmentChairman.findOne({ teacher: tid, status: "active" }).select("startDate").lean(),
    ]);

    const examinerRoles = assignments
      .filter((row) => !row.examOver)
      .map((assignment) => ({
        id: String(assignment._id),
        role: examinerRole(assignment, tid),
        course: courseOf(assignment.course),
        session: sessionOf(assignment.session),
        semester: assignment.semester,
        studentCount: assignment.thirdExaminer?.studentCount ?? null,
      }));

    const committeeMemberships = committees.map((committee) => {
      const session = sessionOf(committee.session);
      return {
        id: String(committee._id),
        role: committeeRole(committee, tid),
        session: session.session,
        batch: session.batch,
        semester: committee.semester,
        start: committee.start,
        end: committee.end,
        members: COMMITTEE_SLOTS.map(([slot, label]) => {
          const person = committee[slot];
          if (!person) return null;
          return { id: teacherIdOf(person), name: person.name || "Unknown teacher", role: label };
        }).filter(Boolean),
      };
    });

    const invigilation = routines.map((routine) => ({
      id: String(routine._id),
      course: courseOf(routine.course),
      session: sessionOf(routine.session),
      semester: routine.semester,
      date: routine.date,
      time: routine.time || null,
      kind: routine.kind || null,
    }));

    const otherResponsibilities = [];
    if (chairmanship) {
      otherResponsibilities.push({
        type: "chairman",
        label: "Department Chairman",
        since: chairmanship.startDate,
      });
    }

    return res.json({
      counts: {
        examiner: examinerRoles.length,
        committee: committeeMemberships.length,
        invigilation: invigilation.length,
        other: otherResponsibilities.length,
      },
      examinerRoles,
      committeeMemberships,
      invigilation,
      otherResponsibilities,
    });
  } catch (err) {
    return next(err);
  }
}

export { getProfile, updateProfile, getCurrentCourses, getCurrentDuties, getTeachingHistory };
