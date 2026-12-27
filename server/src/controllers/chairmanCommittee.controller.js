import mongoose from "mongoose";

import ExamCommittee from "../models/examCommittee.model.js";
import Routine, { PUBLISHED } from "../models/routine.model.js";
import Teacher from "../models/teacher.model.js";
import {
  MAX_SEMESTER,
  busyTeachers,
  listEligibleChairmen as getChairmenForBatch,
  termOfSemester,
  termStart,
} from "../services/committeeEligibility.js";
import { createCommittee } from "../services/committee.service.js";
import { appTimeZone, startOfDayInTZ } from "../utils/timezone.js";

const COMMITTEE_SLOTS = [
  ["chairman", "Committee chairman"],
  ["member1", "Member 1"],
  ["member2", "Member 2"],
  ["tabulator1", "Tabulator 1"],
  ["tabulator2", "Tabulator 2"],
];

const STATES = ["running", "scheduled", "completed", "inactive"];

function invalidId(message = "Invalid id") {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function notFound(message = "Not found") {
  const err = new Error(message);
  err.status = 404;
  return err;
}

function calendarDay(date) {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone: appTimeZone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return dtf.format(date);
}

function personOf(value) {
  if (!value) return null;
  const id = String(value._id || value);
  if (!id) return null;
  return { id, name: value.name || "Unknown teacher" };
}

// A committee counts as running while it is active and its date window covers today.
function committeeState(committee, now, startOfToday) {
  if (committee.status !== "active") return committee.status;
  if (committee.start > now) return "scheduled";
  if (committee.end < startOfToday) return "completed";
  return "running";
}

function termLabel(semester) {
  const term = termOfSemester(semester);
  return term ? `Semesters ${term[0]} & ${term[1]}` : `Semester ${semester}`;
}

function shapeCommittee(committee, now, startOfToday) {
  const batch = committee.session?.batch || null;
  const academicSession = committee.session?.session || null;
  const term = termOfSemester(committee.semester);
  const members = COMMITTEE_SLOTS.map(([slot, role]) => {
    const person = personOf(committee[slot]);
    return person ? { ...person, role } : null;
  }).filter(Boolean);

  return {
    id: String(committee._id),
    identifier: `${batch || "Batch"} · ${termLabel(committee.semester)}`,
    academicSession,
    batch,
    sessionId: committee.session?._id ? String(committee.session._id) : String(committee.session),
    semester: committee.semester,
    semesterEnd: term ? term[1] : null,
    semesterLabel: termLabel(committee.semester),
    start: committee.start,
    end: committee.end,
    status: committee.status,
    state: committeeState(committee, now, startOfToday),
    chairman: personOf(committee.chairman),
    member1: personOf(committee.member1),
    member2: personOf(committee.member2),
    members,
    memberCount: members.length,
    external: committee.external
      ? { name: committee.external.name, institution: committee.external.institution || null }
      : null,
  };
}

function shapeExam(routine, today) {
  const course = routine.course || {};
  return {
    id: String(routine._id),
    name: course.course_name || "Examination",
    type: course.course_type || null,
    course: {
      code: course.course_code || null,
      name: course.course_name || null,
      type: course.course_type || null,
    },
    semester: routine.semester,
    date: routine.date,
    time: routine.time || null,
    status: calendarDay(routine.date) === today ? "Today" : "Scheduled",
  };
}

function matchesQuery(committee, needle) {
  if (!needle) return true;
  const haystack = [
    committee.identifier,
    committee.batch,
    committee.academicSession,
    committee.chairman?.name,
    ...committee.members.map((member) => member.name),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

// GET /api/chairman/committees — every committee with composition and running state.
async function listChairmanCommittees(req, res, next) {
  try {
    const now = new Date();
    const startOfToday = startOfDayInTZ(now);

    const filter = {};
    if (req.query.session !== undefined) {
      if (!mongoose.isValidObjectId(req.query.session)) return next(invalidId("Invalid session id"));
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

    const rows = await ExamCommittee.find(filter)
      .sort({ start: -1 })
      .populate("chairman member1 member2 tabulator1 tabulator2", "name")
      .populate("session", "session batch")
      .lean();

    const all = rows.map((row) => shapeCommittee(row, now, startOfToday));

    const examRows = await Routine.aggregate([
      { $match: { ...PUBLISHED, date: { $gte: startOfToday } } },
      { $group: { _id: { session: "$session", semester: "$semester" }, count: { $sum: 1 } } },
    ]);
    const examCounts = new Map();
    for (const row of examRows) {
      examCounts.set(`${row._id.session}:${row._id.semester}`, row.count);
    }

    const state = req.query.state;
    if (state !== undefined && !STATES.includes(state)) {
      const err = new Error("Invalid state");
      err.status = 400;
      return next(err);
    }

    const needle =
      typeof req.query.q === "string" && req.query.q.trim()
        ? req.query.q.trim().slice(0, 100).toLowerCase()
        : "";

    const committees = all
      .map((committee) => {
        const start = termStart(committee.semester) ?? committee.semester;
        const upcomingExamCount =
          (examCounts.get(`${committee.sessionId}:${start}`) || 0) +
          (examCounts.get(`${committee.sessionId}:${start + 1}`) || 0);
        return { ...committee, upcomingExamCount };
      })
      .filter((committee) => (state ? committee.state === state : true))
      .filter((committee) => matchesQuery(committee, needle));

    return res.json({
      count: committees.length,
      total: all.length,
      upcomingExamTotal: examRows.reduce((sum, row) => sum + row.count, 0),
      committees,
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/chairman/committees/:id — one committee plus its upcoming examinations.
async function getChairmanCommittee(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return next(invalidId());

    const now = new Date();
    const startOfToday = startOfDayInTZ(now);
    const today = calendarDay(now);

    const committee = await ExamCommittee.findById(id)
      .populate("chairman member1 member2 tabulator1 tabulator2", "name")
      .populate("session", "session batch")
      .lean();
    if (!committee) return next(notFound("Committee not found"));

    const sessionId = committee.session?._id || committee.session;
    const start = termStart(committee.semester) ?? committee.semester;
    const exams = await Routine.find({
      ...PUBLISHED,
      session: sessionId,
      semester: { $in: [start, start + 1] },
      date: { $gte: startOfToday },
    })
      .sort({ date: 1, time: 1 })
      .populate("course", "course_code course_name course_type")
      .lean();

    const shaped = shapeCommittee(committee, now, startOfToday);

    return res.json({
      data: {
        ...shaped,
        upcomingExams: exams.map((routine) => shapeExam(routine, today)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/chairman/committees/eligible-teachers — who may be assigned right now.
// Teachers on another active committee are unavailable. ?committee=<id> is the one being
// edited. `canChair` marks who may also be chairman of the batch.
async function listEligibleTeachers(req, res, next) {
  try {
    const teachers = await Teacher.find({ status: "active" }).sort({ name: 1 }).select("name").lean();
    const exclude = req.query.committee || null;
    const busy = await busyTeachers(exclude);
    const blocked = new Map();
    if (req.query.session !== undefined) {
      const { unavailable } = await getChairmenForBatch(req.query.session, exclude);
      for (const teacher of unavailable) blocked.set(teacher.id, teacher.reason);
    }
    const eligible = [];
    const unavailable = [];
    for (const teacher of teachers) {
      const id = String(teacher._id);
      const item = { id, name: teacher.name };
      const chairReason = blocked.get(id) || null;
      if (busy.has(id)) {
        unavailable.push({ ...item, reason: "Already on another active exam committee" });
      } else eligible.push({ ...item, canChair: !chairReason, chairReason });
    }
    return res.json({ eligible, unavailable, total: teachers.length });
  } catch (err) {
    return next(err);
  }
}

// POST /api/chairman/committees — same rules as POST /api/committees.
async function createChairmanCommittee(req, res, next) {
  try {
    const created = await createCommittee(req.body, req.user.sub);
    const now = new Date();
    await created.populate([
      { path: "chairman member1 member2", select: "name" },
      { path: "session", select: "session batch" },
    ]);
    const shaped = shapeCommittee(created.toObject(), now, startOfDayInTZ(now));
    return res.status(201).json({ data: { ...shaped, upcomingExams: [] } });
  } catch (err) {
    return next(err);
  }
}

export {
  listChairmanCommittees,
  getChairmanCommittee,
  listEligibleTeachers,
  createChairmanCommittee,
};
