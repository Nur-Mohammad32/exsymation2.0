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
const names = ["head", "chair", "member1", "member2", "teacher5", "teacher6", "teacher7", "teacher8", "teacher9", "teacher10", "teacher11", "teacher12"];
const people = {};
for (const name of names) {
  people[name] = await makeTeacher(`Dr. ${name}`, { email: `${name}@example.com`, passwordHash });
}
await makeDepartmentChairman(people.head);
const batch = await makeBatch("32", { session: "2022-23" });
await makeBatch("34", { session: "2024-25" });
const courses = await Course.create([
  { course_code: "CSE101", course_name: "Structured Programming", course_type: "Theory", course_credit: 3 },
  { course_code: "CSE102", course_name: "Structured Programming Lab", course_type: "Lab", course_credit: 1.5 },
  { course_code: "CSE103", course_name: "Discrete Mathematics", course_type: "Theory", course_credit: 3 },
]);
await SemesterCourse.create({ semester: 1, course_list: courses.map((course) => course._id) });
const res = await as(people.head).post(
  "/api/committees",
  committeeBody(batch, [people.chair, people.member1, people.member2])
);
if (res.status !== 201) throw new Error(res.text);
for (const course of courses) await setCourseTeachers(batch, 1, course, [people.teacher7]);
const port = process.env.PORT || 3000;
app.listen(port, (err) => {
  if (err) throw err;
  console.log("ready");
});
