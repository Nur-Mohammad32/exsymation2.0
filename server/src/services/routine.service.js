import { invigilatorLimits } from "../config/exam.js";
import ExamCommittee from "../models/examCommittee.model.js";
import Proceedings from "../models/proceedings.model.js";
import Routine, { PUBLISHED } from "../models/routine.model.js";
import Session from "../models/session.model.js";
import Teacher from "../models/teacher.model.js";
import { wallClock, zonedDateTime } from "../utils/timezone.js";
import { assertActiveTeachers, membershipFilter } from "./committee.service.js";
import { httpError, objectId, termStart } from "./committeeEligibility.js";
import { committeeCourses, findCommitteeCourse, semestersOf } from "./examAssignment.service.js";

const COURSE_TYPE = { theory: "Theory", lab: "Lab" };
const DETAILS = [
  { path: "course", select: "course_code course_name course_type" },
  { path: "invigilators", select: "name" },
];

function scope(committee) {
  return { session: committee.session, semester: { $in: semestersOf(committee) } };
}

function shape(routine) {
  const start = routine.startsAt ? wallClock(routine.startsAt) : null;
  const end = routine.endsAt ? wallClock(routine.endsAt) : null;
  return {
    _id: routine._id,
    kind: routine.kind,
    semester: routine.semester,
    course: routine.course,
    day: start?.day || wallClock(routine.date).day,
    startTime: start?.time || routine.time,
    endTime: end?.time || null,
    invigilators: routine.invigilators,
    status: routine.status || "published",
  };
}

async function listRoutines(committee, kind) {
  const [rows, courses] = await Promise.all([
    Routine.find({ ...scope(committee), kind }).sort({ startsAt: 1 }).populate(DETAILS).lean(),
    committeeCourses(committee),
  ]);
  return {
    routines: rows.map(shape),
    courses: courses.filter((row) => row.course.course_type === COURSE_TYPE[kind]),
    limits: invigilatorLimits(kind),
  };
}

function period({ day, startTime, endTime }) {
  const startsAt = zonedDateTime(day, startTime);
  const endsAt = zonedDateTime(day, endTime);
  if (Number.isNaN(startsAt.getTime()) || wallClock(startsAt).day !== day) {
    throw httpError("Enter a valid examination date");
  }
  if (!(startsAt < endsAt)) throw httpError("The end time must be after the start time");
  return { startsAt, endsAt };
}

// Two periods overlap when each starts before the other ends. Back-to-back is fine.
// Drafts count too, so two committees cannot plan on the same teacher.
function findOverlaps({ invigilators, startsAt, endsAt, excludeId }) {
  const filter = { startsAt: { $lt: endsAt }, endsAt: { $gt: startsAt } };
  if (invigilators) filter.invigilators = { $in: invigilators };
  if (excludeId) filter._id = { $ne: excludeId };
  return Routine.find(filter)
    .populate("invigilators", "name")
    .populate("course", "course_code")
    .populate("session", "batch")
    .lean();
}

function describeDuty(routine) {
  const start = wallClock(routine.startsAt);
  const course = routine.course?.course_code || "an exam";
  return `${course}, batch ${routine.session?.batch || "?"}, ${start.day} ${start.time}-${wallClock(routine.endsAt).time}`;
}

async function assertNoConflict(input) {
  if (input.invigilators.length === 0) return;
  const wanted = new Set(input.invigilators.map(String));
  const messages = (await findOverlaps(input)).flatMap((routine) =>
    routine.invigilators
      .filter((teacher) => wanted.has(String(teacher._id)))
      .map((teacher) => `${teacher.name} already has a duty at that time (${describeDuty(routine)})`)
  );
  if (messages.length > 0) throw httpError(messages.join(". "), 409);
}

async function assertSingleTheoryExam(committee, kind, course, excludeId) {
  if (kind !== "theory") return;
  const filter = { ...scope(committee), kind, course: course._id };
  if (excludeId) filter._id = { $ne: excludeId };
  if (await Routine.exists(filter)) {
    throw httpError(`${course.course_code} already has a theory exam in this routine`, 409);
  }
}

async function findRoutine(committee, routineId) {
  const routine = await Routine.findOne({
    _id: objectId(routineId, "Invalid routine id"),
    ...scope(committee),
  });
  if (!routine) throw httpError("Routine not found", 404);
  return routine;
}

async function saveRoutine(committee, input, routineId = null) {
  const existing = routineId ? await findRoutine(committee, routineId) : null;
  const kind = existing?.kind || input.kind;
  const { semester, course } = await findCommitteeCourse(committee, input.course);
  if (course.course_type !== COURSE_TYPE[kind]) {
    throw httpError(`${course.course_code} is not a ${kind} course`);
  }
  await assertSingleTheoryExam(committee, kind, course, existing?._id);

  const { startsAt, endsAt } = period(input);
  const invigilators = input.invigilators;
  const { min, max } = invigilatorLimits(kind);
  if (invigilators.length > max) throw httpError(`Assign at most ${max} invigilators`);
  if (existing && existing.status !== "draft" && invigilators.length < min) {
    throw httpError(`A published ${kind} exam needs at least ${min} invigilators`);
  }
  const before = new Set((existing?.invigilators || []).map(String));
  await assertActiveTeachers(invigilators.filter((id) => !before.has(id)));

  const slot = { invigilators, startsAt, endsAt };
  await assertNoConflict({ ...slot, excludeId: existing?._id });

  const values = {
    ...slot,
    session: committee.session,
    semester,
    course: course._id,
    kind,
    date: startsAt,
    time: `${input.startTime}-${input.endTime}`,
  };
  const previous = existing?.toObject();
  const doc = existing ? existing.set(values) : new Routine(values);
  await doc.save();

  // Someone else may have saved in between. Checking again after writing means two
  // clashing saves can never both survive: at least one of them sees the other.
  try {
    await assertNoConflict({ ...slot, excludeId: doc._id });
  } catch (err) {
    if (previous) await Routine.replaceOne({ _id: doc._id }, previous);
    else await Routine.deleteOne({ _id: doc._id });
    throw err;
  }
  return { doc, previous };
}

async function deleteRoutine(committee, routineId) {
  const routine = await findRoutine(committee, routineId);
  if (routine.status !== "draft" && routine.date <= new Date()) {
    throw httpError("A published exam that has already started is kept as a record", 409);
  }
  await routine.deleteOne();
  return routine;
}

// Publishes every draft of one kind, or none of them if any has a problem.
async function publishRoutines(committee, kind) {
  const drafts = await Routine.find({ ...scope(committee), kind, status: "draft" })
    .sort({ startsAt: 1 })
    .populate("course", "course_code");
  if (drafts.length === 0) throw httpError("There is nothing to publish", 409);

  const { min, max } = invigilatorLimits(kind);
  const problems = [];
  for (const draft of drafts) {
    const count = draft.invigilators.length;
    if (count < min || count > max) {
      const needed = min === max ? min : `${min}-${max}`;
      problems.push(`${draft.course.course_code} has ${count} invigilators but needs ${needed}`);
    }
    try {
      await assertActiveTeachers(draft.invigilators);
      await assertNoConflict({
        invigilators: draft.invigilators,
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
        excludeId: draft._id,
      });
    } catch (err) {
      if (!err.status) throw err;
      problems.push(`${draft.course.course_code}: ${err.message}`);
    }
  }
  if (problems.length > 0) throw httpError(problems.join(". "), 409);

  await Routine.updateMany(
    { _id: { $in: drafts.map((draft) => draft._id) }, status: "draft" },
    { $set: { status: "published", publishedAt: new Date() } }
  );
  return drafts;
}

// Active teachers, with the reason anyone is busy during the given period.
async function listInvigilators(input) {
  const { startsAt, endsAt } = period(input);
  const [teachers, overlaps] = await Promise.all([
    Teacher.find({ status: "active" }).sort({ name: 1 }).select("name").lean(),
    findOverlaps({ startsAt, endsAt, excludeId: input.exclude }),
  ]);
  const busy = new Map();
  for (const routine of overlaps) {
    for (const teacher of routine.invigilators) busy.set(String(teacher._id), describeDuty(routine));
  }
  return teachers.map((teacher) => ({ ...teacher, busy: busy.get(String(teacher._id)) || null }));
}

// Everything printed on a copy of one semester's published routine. It is read from the stored exams each time,
// so a copy is never out of date. Open to its invigilators and to that term's exam committee.
async function getRoutineCopy({ session, semester, kind }, teacherId) {
  const filter = { ...PUBLISHED, session: objectId(session, "Invalid batch id"), semester, kind };
  const [batch, exams, onCommittee] = await Promise.all([
    Session.findById(filter.session).select("session batch").lean(),
    Routine.find(filter).sort({ startsAt: 1 }).populate(DETAILS).lean(),
    ExamCommittee.exists({ session: filter.session, semester: termStart(semester), ...membershipFilter(teacherId) }),
  ]);
  const invigilates = exams.some((exam) => exam.invigilators.some(({ _id }) => String(_id) === String(teacherId)));
  if (!batch || exams.length === 0 || !(onCommittee || invigilates)) throw httpError("Routine not found", 404);

  // The names the chairmen typed on their latest কার্যবিবরণী, if there is one.
  const heading = await Proceedings.findOne({ university: { $ne: "" }, department: { $ne: "" } })
    .sort({ updatedAt: -1 })
    .select("university department")
    .lean();
  return {
    kind,
    semester,
    batch: batch.batch,
    session: batch.session,
    heading,
    exams: exams.map(shape),
    updatedAt: new Date(Math.max(...exams.map((exam) => exam.updatedAt || exam.date))),
  };
}

export { PUBLISHED, scope, shape, listRoutines, saveRoutine, deleteRoutine, publishRoutines, listInvigilators, getRoutineCopy };
