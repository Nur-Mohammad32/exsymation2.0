import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  as,
  clearDb,
  committeeBody,
  makeBatch,
  makeDepartmentChairman,
  makeTeacher,
  setCourseTeachers,
  startDb,
  stopDb,
} from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { default: CourseAssignment } = await import("../src/models/courseAssignment.model.js");
const { default: Session } = await import("../src/models/session.model.js");

const ME = "/api/me/profile";
let head, chair, m1, m2, teacher, other, batch, courses;
const s = (doc) => String(doc._id);
const get = async (user, page) => (await as(user).get(`${ME}/${page}`)).body;
const inbox = async (user) => (await as(user).get("/api/notifications")).body.data;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  [head, chair, m1, m2, teacher, other] = await Promise.all(
    ["Head", "Chair", "M1", "M2", "Teacher", "Other"].map((n) => makeTeacher(n)),
  );
  await makeDepartmentChairman(head);
  batch = await makeBatch("32");
  courses = await Course.create(
    [1, 2].map((n) => ({ course_code: `CSE10${n}`, course_name: `C${n}`, course_type: "Theory", course_credit: 3 })),
  );
  await SemesterCourse.create({ semester: 1, course_list: courses.map((c) => c._id) });
});

const codes = (body) => body.sessions.flatMap((row) => row.courses.map((c) => c.course_code)).sort();
async function makeCommittee() {
  const res = await as(head).post("/api/committees", committeeBody(batch, [chair, m1, m2]));
  assert.equal(res.status, 201);
  return `/api/committees/${res.body.data._id}`;
}

describe("current courses and teaching history", () => {
  it("lists what the teacher teaches now, and only for that teacher", async () => {
    assert.deepEqual(await get(teacher, "courses"), { count: 0, totalCredits: 0, sessions: [] });
    for (const course of courses) await setCourseTeachers(batch, 1, course, [teacher]);
    const body = await get(teacher, "courses");
    assert.deepEqual(codes(body), ["CSE101", "CSE102"]);
    assert.equal(body.totalCredits, 6);
    assert.deepEqual((await get(teacher, "history")).data, []);
    assert.equal((await get(other, "courses")).count, 0);
  });

  it("does not call an examiner of a course its teacher", async () => {
    await CourseAssignment.create({
      session: batch._id,
      semester: 1,
      course: courses[0]._id,
      firstExaminers: [teacher._id],
      secondExaminer: other._id,
    });
    assert.equal((await get(other, "courses")).count, 0);
    assert.deepEqual(
      (await get(other, "duties")).examinerRoles.map((r) => r.role),
      ["Second examiner"],
    );
  });

  it("moves a course to the history when the batch leaves the semester", async () => {
    await setCourseTeachers(batch, 1, courses[0], [teacher]);
    const url = await makeCommittee();
    await as(chair).put(`${url}/assignments/${s(courses[0])}`, { secondExaminer: s(other), thirdExaminer: null });
    await Session.updateOne({ _id: batch._id }, { current_semester: 2 });

    assert.equal((await get(teacher, "courses")).count, 0);
    const [row] = (await get(teacher, "history")).data;
    assert.equal(row.role, "Course teacher");
    assert.equal(row.course.course_code, "CSE101");
    assert.deepEqual([row.session.session, row.session.batch, row.semester], ["S-32", "32", 1]);
    // The examination is still running, so the examiner duties stay.
    assert.equal((await get(teacher, "duties")).examinerRoles.length, 1);
    assert.deepEqual((await get(other, "history")).data, []);

    await as(chair).patch(`${url}/status`, { status: "completed" });
    assert.equal((await get(teacher, "duties")).examinerRoles.length, 0);
    assert.equal((await get(other, "duties")).examinerRoles.length, 0);
    assert.deepEqual(
      (await get(other, "history")).data.map((r) => r.role),
      ["Second examiner"],
    );
  });

  it("moves everything of an inactive batch to the history", async () => {
    await setCourseTeachers(batch, 1, courses[0], [teacher]);
    await Session.updateOne({ _id: batch._id }, { status: "inactive" });
    assert.equal((await get(teacher, "courses")).count, 0);
    assert.equal((await get(teacher, "history")).data.length, 1);
  });

  it("needs a signed-in teacher who has changed the first password", async () => {
    const fresh = await makeTeacher("Fresh", { mustChangePassword: true });
    for (const page of ["courses", "duties", "history"]) {
      assert.equal((await as(fresh).get(`${ME}/${page}`)).status, 403);
      assert.equal((await as({ _id: "000000000000000000000000" }).get(`${ME}/${page}`)).status, 401);
    }
  });
});

describe("committee assignments", () => {
  it("tell each teacher about their own position, and nobody else", async () => {
    const url = await makeCommittee();
    const [row] = await inbox(chair);
    assert.match(row.body, /You are now the Exam Committee Chairman of the exam committee of batch 32/);
    assert.equal(row.link, url.replace("/api", ""));
    assert.match((await inbox(m1))[0].body, /an internal member/);
    assert.equal((await inbox(other)).length, 0);
    assert.equal((await inbox(head)).length, 0);
    assert.equal((await get(m1, "duties")).committeeMemberships.length, 1);
  });

  it("report tabulators, replaced members and a new status", async () => {
    const url = await makeCommittee();
    const save = (a, b) => as(chair).put(`${url}/tabulators`, { tabulator1: s(a), tabulator2: s(b) });
    assert.equal((await save(teacher, other)).status, 200);
    assert.match((await inbox(teacher))[0].body, /a tabulator/);
    // Saving the same people again is not news.
    await save(other, teacher);
    assert.equal((await inbox(teacher)).length, 1);

    const extra = await makeTeacher("Extra");
    assert.equal((await as(head).patch(url, { member2: s(extra) })).status, 200);
    assert.match((await inbox(extra))[0].body, /an internal member/);
    assert.match((await inbox(m2))[0].body, /no longer on/);
    assert.equal((await inbox(m1)).length, 1);

    await as(chair).patch(`${url}/status`, { status: "completed" });
    assert.match((await inbox(m1))[0].body, /marked as completed/);
    assert.equal((await inbox(chair)).length, 1);
  });
});
