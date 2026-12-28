import mongoose from "mongoose";

import ExamCommittee from "../models/examCommittee.model.js";
import CourseAssignment from "../models/courseAssignment.model.js";
import SemesterCourse from "../models/semesterCourse.model.js";
import Session from "../models/session.model.js";
import { assertActiveTeachers, assertDistinct, notifyCommittee } from "./committee.service.js";
import { httpError, objectId, termStart } from "./committeeEligibility.js";

const COURSE_FIELDS = "course_code course_name course_type course_credit";

function semestersOf(committee) {
  return [committee.semester, committee.semester + 1];
}

// Courses of the given semesters, from the admin's semester course lists.
async function coursesOf(semesters) {
  const lists = await SemesterCourse.find({ semester: { $in: semesters } })
    .sort({ semester: 1 })
    .populate("course_list", COURSE_FIELDS)
    .lean();
  return lists.flatMap((list) =>
    list.course_list.filter(Boolean).map((course) => ({ semester: list.semester, course }))
  );
}

const committeeCourses = (committee) => coursesOf(semestersOf(committee));

async function findCommitteeCourse(committee, courseId) {
  objectId(courseId, "Invalid course id");
  const found = (await committeeCourses(committee)).find(
    (row) => String(row.course._id) === String(courseId)
  );
  if (!found) throw httpError("This course is not in the committee's semesters", 404);
  return found;
}

async function listAssignments(committee) {
  const [courses, saved] = await Promise.all([
    committeeCourses(committee),
    CourseAssignment.find({ session: committee.session, semester: { $in: semestersOf(committee) } })
      .populate("course", COURSE_FIELDS)
      .populate("firstExaminers secondExaminer thirdExaminer.teacher", "name")
      .lean(),
  ]);
  // Keep assignments whose course has since left the semester list: they are history.
  const listed = new Set(courses.map((row) => `${row.semester}:${row.course._id}`));
  const extra = saved
    .filter((row) => row.course && !listed.has(`${row.semester}:${row.course._id}`))
    .map((row) => ({ semester: row.semester, course: row.course }));

  return [...courses, ...extra].map(({ semester, course }) => {
    const row = saved.find(
      (item) => item.semester === semester && String(item.course?._id) === String(course._id)
    );
    const firstExaminers = row?.firstExaminers || [];
    const secondExaminer = row?.secondExaminer || null;
    return {
      semester,
      course,
      firstExaminers,
      secondExaminer,
      thirdExaminer: row?.thirdExaminer?.teacher ? row.thirdExaminer : null,
      complete: firstExaminers.length > 0 && Boolean(secondExaminer),
    };
  });
}

async function saveAssignment(committee, courseId, input) {
  const { semester, course } = await findCommitteeCourse(committee, courseId);
  const key = { session: committee.session, semester, course: course._id };
  const doc = (await CourseAssignment.findOne(key)) || new CourseAssignment(key);

  // The admin records who teaches the course; the committee chairman cannot change it.
  const first = (doc.firstExaminers || []).map(String);
  const third = input.thirdExaminer?.teacher || null;
  const people = [...first, input.secondExaminer, third].filter(Boolean);
  if (new Set(people).size !== people.length) {
    throw httpError("The first, second and third examiners must be different teachers");
  }
  if (third && (first.length === 0 || !input.secondExaminer)) {
    throw httpError("A third examiner can be added once the course has a first and second examiner");
  }

  // Someone already assigned may have been deactivated since; only check new names.
  const before = new Set(
    [...first, doc.secondExaminer, doc.thirdExaminer?.teacher].filter(Boolean).map(String)
  );
  await assertActiveTeachers(people.filter((id) => !before.has(id)));

  const studentCount = input.thirdExaminer?.studentCount;
  if (studentCount) {
    const batch = await Session.findById(committee.session).select("student_number").lean();
    if (batch && studentCount > batch.student_number) {
      throw httpError(`The batch has only ${batch.student_number} students`);
    }
  }

  doc.secondExaminer = input.secondExaminer || undefined;
  doc.thirdExaminer = third ? { teacher: third, studentCount } : undefined;
  return saveRow(doc);
}

// The admin and the committee chairman may both create the row for a course.
async function saveRow(doc) {
  try {
    return await doc.save();
  } catch (err) {
    if (err.code === 11000) throw httpError("Someone just changed this course. Try again.", 409);
    throw err;
  }
}

async function findBatchTerm(batchId, semester) {
  const session = objectId(batchId, "Select a batch");
  if (termStart(semester) === null) throw httpError("Select a semester from 1 to 10");
  if (!(await Session.exists({ _id: session }))) throw httpError("Batch not found", 404);
  return session;
}

// Admin: who teaches each course of a batch's semester.
async function listCourseTeachers(batchId, semester) {
  const session = await findBatchTerm(batchId, semester);
  const [courses, saved] = await Promise.all([
    coursesOf([semester]),
    CourseAssignment.find({ session, semester }).populate("firstExaminers", "name").lean(),
  ]);
  return courses.map(({ course }) => ({
    course,
    teachers:
      saved.find((row) => String(row.course) === String(course._id))?.firstExaminers || [],
  }));
}

async function saveCourseTeachers(batchId, semester, courseId, teachers) {
  const session = await findBatchTerm(batchId, semester);
  const course = objectId(courseId, "Invalid course id");
  if (!(await coursesOf([semester])).some((row) => String(row.course._id) === String(course))) {
    throw httpError("This course is not in the semester", 404);
  }

  // A completed examination is a finished record.
  const start = termStart(semester);
  const committees = await ExamCommittee.find({ session, semester: { $in: [start, start + 1] } })
    .select("status")
    .lean();
  const has = (status) => committees.some((row) => row.status === status);
  if (has("completed") && !has("active")) {
    throw httpError("This examination is completed, so its course teachers cannot change", 409);
  }

  const key = { session, semester, course };
  const doc = (await CourseAssignment.findOne(key)) || new CourseAssignment(key);
  const others = [doc.secondExaminer, doc.thirdExaminer?.teacher].filter(Boolean).map(String);
  if (new Set(teachers).size !== teachers.length) {
    throw httpError("Select each teacher only once");
  }
  if (teachers.some((id) => others.includes(id))) {
    throw httpError(
      "This teacher is already the second or third examiner of the course. The Exam Committee Chairman must change that first.",
      409
    );
  }
  if (teachers.length === 0 && doc.thirdExaminer?.teacher) {
    throw httpError("This course already has a third examiner, so it needs a teacher", 409);
  }
  const before = new Set((doc.firstExaminers || []).map(String));
  await assertActiveTeachers(teachers.filter((id) => !before.has(id)));
  doc.firstExaminers = teachers;
  return saveRow(doc);
}

async function saveTabulators(committee, { tabulator1, tabulator2 }) {
  assertDistinct([
    committee.chairman,
    committee.member1,
    committee.member2,
    tabulator1,
    tabulator2,
  ]);
  const before = [committee.tabulator1, committee.tabulator2].map(String);
  await assertActiveTeachers([tabulator1, tabulator2].filter((id) => !before.includes(id)));
  committee.tabulator1 = tabulator1;
  committee.tabulator2 = tabulator2;
  await committee.save();
  const kept = (id) => [tabulator1, tabulator2].includes(id);
  await notifyCommittee(committee, committee.chairman, {
    slots: ["tabulator1", "tabulator2"].filter((slot) => !before.includes(String(committee[slot]))),
    removed: before.filter((id) => mongoose.isValidObjectId(id) && !kept(id)),
  });
}

export {
  semestersOf,
  committeeCourses,
  findCommitteeCourse,
  listAssignments,
  saveAssignment,
  saveTabulators,
  listCourseTeachers,
  saveCourseTeachers,
};
