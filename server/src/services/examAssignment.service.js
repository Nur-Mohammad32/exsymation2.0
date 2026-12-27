import CourseAssignment from "../models/courseAssignment.model.js";
import SemesterCourse from "../models/semesterCourse.model.js";
import Session from "../models/session.model.js";
import { assertActiveTeachers, assertDistinct } from "./committee.service.js";
import { httpError, objectId } from "./committeeEligibility.js";

const COURSE_FIELDS = "course_code course_name course_type course_credit";

function semestersOf(committee) {
  return [committee.semester, committee.semester + 1];
}

// Courses of the committee's two semesters, from the admin's semester course lists.
async function committeeCourses(committee) {
  const lists = await SemesterCourse.find({ semester: { $in: semestersOf(committee) } })
    .sort({ semester: 1 })
    .populate("course_list", COURSE_FIELDS)
    .lean();
  return lists.flatMap((list) =>
    list.course_list.filter(Boolean).map((course) => ({ semester: list.semester, course }))
  );
}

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

  const third = input.thirdExaminer?.teacher || null;
  const people = [...input.firstExaminers, input.secondExaminer, third].filter(Boolean);
  if (new Set(people).size !== people.length) {
    throw httpError("The first, second and third examiners must be different teachers");
  }
  if (third && (input.firstExaminers.length === 0 || !input.secondExaminer)) {
    throw httpError("Assign the first and second examiners before adding a third examiner");
  }

  // Someone already assigned may have been deactivated since; only check new names.
  const before = new Set(
    [...(doc.firstExaminers || []), doc.secondExaminer, doc.thirdExaminer?.teacher]
      .filter(Boolean)
      .map(String)
  );
  await assertActiveTeachers(people.filter((id) => !before.has(id)));

  const studentCount = input.thirdExaminer?.studentCount;
  if (studentCount) {
    const batch = await Session.findById(committee.session).select("student_number").lean();
    if (batch && studentCount > batch.student_number) {
      throw httpError(`The batch has only ${batch.student_number} students`);
    }
  }

  doc.firstExaminers = input.firstExaminers;
  doc.secondExaminer = input.secondExaminer || undefined;
  doc.thirdExaminer = third ? { teacher: third, studentCount } : undefined;
  await doc.save();
  return doc;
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
}

export { semestersOf, committeeCourses, findCommitteeCourse, listAssignments, saveAssignment, saveTabulators };
