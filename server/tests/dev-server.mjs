// Local only: the real API on an in-memory database with sample accounts.
// Run: node tests/dev-server.mjs   (password for every account: Password123)
import { committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, setCourseTeachers, startDb, as } from "./helpers.js";

const { default: app } = await import("../src/app.js");
const { default: Admin } = await import("../src/models/admin.model.js");
const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { hashPassword } = await import("../src/utils/password.util.js");

await startDb();
const passwordHash = await hashPassword("Password123");
await Admin.create({ username: "admin", passwordHash });
const names = ["head", "chair", "member1", "member2", "teacher5", "teacher6", "teacher7", "teacher8", "teacher9", "teacher10", "teacher11", "teacher12", "teacher13", "teacher14"];
const people = {};
for (const name of names) {
  people[name] = await makeTeacher(`Dr. ${name}`, { email: `${name}@example.com`, passwordHash });
}
await makeDepartmentChairman(people.head);
const batch = await makeBatch("32", { session: "2022-23" });
const finished = await makeBatch("34", { session: "2024-25" });
const courses = await Course.create([
  { course_code: "CSE101", course_name: "Structured Programming", course_type: "Theory", course_credit: 3 },
  { course_code: "CSE102", course_name: "Structured Programming Lab", course_type: "Lab", course_credit: 1.5 },
  { course_code: "CSE103", course_name: "Discrete Mathematics", course_type: "Theory", course_credit: 3 },
  { course_code: "CSE110", course_name: "Viva-Voce", course_type: "Viva-Voce", course_credit: 1 },
]);
await SemesterCourse.create({ semester: 1, course_list: courses.map((course) => course._id) });
const res = await as(people.head).post(
  "/api/committees",
  committeeBody(batch, [people.chair, people.member1, people.member2])
);
if (res.status !== 201) throw new Error(res.text);

// Batch 34 is a finished examination, run by teacher12, ready for its document.
const id = (name) => String(people[name]._id);
const second = await as(people.head).post(
  "/api/committees",
  committeeBody(finished, [people.teacher12, people.teacher13, people.teacher14])
);
const base = `/api/committees/${second.body.data._id}`;
const run = as(people.teacher12);
await run.put(`${base}/tabulators`, { tabulator1: id("teacher5"), tabulator2: id("teacher6") });
for (const [i, course] of courses.slice(0, 3).entries()) {
  const kind = course.course_type.toLowerCase();
  await setCourseTeachers(finished, 1, course, [people.teacher7]);
  await run.put(`${base}/assignments/${course._id}`, {
    secondExaminer: id("teacher8"),
    thirdExaminer: i === 0 ? { teacher: id("teacher9"), studentCount: 6 } : null,
  });
  // The lab exam takes two days.
  for (const day of kind === "lab" ? ["2026-11-02", "2026-11-04"] : [`2026-11-0${i + 1}`]) {
    await run.post(`${base}/routines/${kind}`, {
      course: String(course._id),
      day,
      startTime: "10:00",
      endTime: "13:00",
      invigilators: ["teacher5", "teacher6", "teacher8", "teacher9", "teacher10", "teacher11"].map(id),
    });
  }
}
for (const kind of ["theory", "lab"]) await run.post(`${base}/routines/${kind}/publish`);
for (const course of courses.slice(0, 3)) await setCourseTeachers(batch, 1, course, [people.teacher7]);
// An earlier batch, so teacher7 and teacher8 have a teaching history.
const { default: CourseAssignment } = await import("../src/models/courseAssignment.model.js");
const earlier = await makeBatch("30", { session: "2020-21", status: "inactive", current_semester: 8 });
await CourseAssignment.create(
  courses.slice(0, 2).map((course) => ({
    session: earlier._id,
    semester: 1,
    course: course._id,
    firstExaminers: [people.teacher7._id],
    secondExaminer: people.teacher8._id,
  }))
);
const port = process.env.PORT || 3000;
app.listen(port, (err) => {
  if (err) throw err;
  console.log("ready");
});
