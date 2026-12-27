import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, asAdmin, setCourseTeachers, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { default: Teacher } = await import("../src/models/teacher.model.js");

let head, chair, m1, m2, t1, t2, t3, outsider, batch, theory, foreign, base, id;
const s = (doc) => String(doc._id);

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  [head, chair, m1, m2, t1, t2, t3, outsider] = await Promise.all(
    ["Head", "Chair", "M1", "M2", "T1", "T2", "T3", "Out"].map((n) => makeTeacher(n))
  );
  batch = await makeBatch("32");
  await makeDepartmentChairman(head);
  [theory, foreign] = await Course.create([
    { course_code: "CSE101", course_name: "A", course_type: "Theory", course_credit: 3 },
    { course_code: "CSE501", course_name: "B", course_type: "Theory", course_credit: 3 },
  ]);
  await SemesterCourse.create({ semester: 2, course_list: [theory._id] });
  await SemesterCourse.create({ semester: 5, course_list: [foreign._id] });
  const res = await as(head).post("/api/committees", committeeBody(batch, [chair, m1, m2]));
  id = res.body.data._id;
  base = `/api/committees/${id}`;
  assert.equal((await setCourseTeachers(batch, 2, theory, [t1])).status, 200);
});

const body = (extra = {}) => ({ secondExaminer: s(t2), thirdExaminer: null, ...extra });

describe("examiners", () => {
  it("saves first and second, then a third later, and shows them to the teachers", async () => {
    const url = `${base}/assignments/${s(theory)}`;
    let res = await as(chair).put(url, body({ secondExaminer: null }));
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body.data.progress, { total: 1, complete: 0 });
    res = await as(chair).put(url, body());
    assert.deepEqual(res.body.data.progress, { total: 1, complete: 1 });
    res = await as(chair).put(url, body({ thirdExaminer: { teacher: s(t3), studentCount: 5 } }));
    const [row] = res.body.data.assignments;
    assert.equal(row.semester, 2);
    assert.equal(row.thirdExaminer.teacher.name, "T3");
    assert.equal((await as(t3).get("/api/me/assignments")).body.data.length, 1);
    res = await as(chair).put(url, body());
    assert.equal(res.body.data.assignments[0].thirdExaminer, null);
    assert.equal((await as(t3).get("/api/me/assignments")).body.data.length, 0);
  });

  it("rejects duplicates, early third examiners, bad courses and inactive teachers", async () => {
    const url = `${base}/assignments/${s(theory)}`;
    const third = { teacher: s(t3) };
    const bad = [
      body({ secondExaminer: s(t1) }),
      body({ thirdExaminer: { teacher: s(t1) } }),
      body({ thirdExaminer: { teacher: s(t2) } }),
      body({ secondExaminer: null, thirdExaminer: third }),
      body({ thirdExaminer: { ...third, studentCount: 41 } }),
    ];
    for (const item of bad) assert.equal((await as(chair).put(url, item)).status, 400, JSON.stringify(item));
    assert.equal((await as(chair).put(`${base}/assignments/${s(foreign)}`, body())).status, 404);
    await Teacher.updateOne({ _id: t2._id }, { status: "inactive" });
    assert.equal((await as(chair).put(url, body())).status, 400);
  });
});

describe("course teachers", () => {
  const url = () => `/api/admin/course-teachers/${s(theory)}`;
  const payload = (teachers, extra = {}) => ({ batch: s(batch), semester: 2, teachers: teachers.map(s), ...extra });

  it("are recorded by the admin only and become the first examiners", async () => {
    for (const user of [head, chair, m1, t1]) {
      assert.equal((await as(user).put(url(), payload([t2]))).status, 401);
      assert.equal((await as(user).get(`/api/admin/course-teachers?batch=${s(batch)}&semester=2`)).status, 401);
    }
    const admin = await asAdmin();
    assert.equal((await admin.put(url(), payload([t1, t3]))).status, 200);
    const list = await admin.get(`/api/admin/course-teachers?batch=${s(batch)}&semester=2`);
    assert.deepEqual(list.body.data[0].teachers.map((t) => t.name), ["T1", "T3"]);
    assert.equal((await as(t3).get("/api/me/assignments")).body.data.length, 1);

    // The committee chairman cannot override it.
    const res = await as(chair).put(`${base}/assignments/${s(theory)}`, body({ firstExaminers: [s(outsider)] }));
    assert.deepEqual(res.body.data.assignments[0].firstExaminers.map((t) => t.name), ["T1", "T3"]);
  });

  it("keep the second examiner and reject clashes and bad input", async () => {
    const admin = await asAdmin();
    const row = `${base}/assignments/${s(theory)}`;
    await as(chair).put(row, body({ thirdExaminer: { teacher: s(t3) } }));
    assert.equal((await admin.put(url(), payload([t2]))).status, 409);
    assert.equal((await admin.put(url(), payload([t3]))).status, 409);
    assert.equal((await admin.put(url(), payload([]))).status, 409);
    assert.equal((await admin.put(url(), payload([t1, t1]))).status, 400);
    assert.equal((await admin.put(url(), payload([t1], { semester: 5 }))).status, 404);
    assert.equal((await admin.put(url(), payload([t1], { batch: s(theory) }))).status, 404);
    assert.equal((await admin.get("/api/admin/course-teachers?batch=x&semester=2")).status, 400);
    assert.equal((await admin.get(`/api/admin/course-teachers?batch=${s(batch)}&semester=11`)).status, 400);
    assert.equal((await admin.put(url(), payload([outsider]))).status, 200);
    const [saved] = (await as(chair).get(`${base}/assignments`)).body.data.assignments;
    assert.equal(saved.firstExaminers[0].name, "Out");
    assert.equal(saved.secondExaminer.name, "T2");
  });

  it("cannot change after the examination is completed", async () => {
    await as(chair).patch(`${base}/status`, { status: "completed" });
    assert.equal((await setCourseTeachers(batch, 2, theory, [outsider])).status, 409);
    await as(head).patch(`${base}/status`, { status: "active" });
    assert.equal((await setCourseTeachers(batch, 2, theory, [outsider])).status, 200);
  });

  it("do not tie the committee to its batch on their own", async () => {
    const other = await makeBatch("34");
    assert.equal((await as(head).patch(base, { session: s(other) })).status, 200);
  });

  it("let the chairman pick a second examiner first, but not a third", async () => {
    await setCourseTeachers(batch, 2, theory, []);
    const row = `${base}/assignments/${s(theory)}`;
    assert.equal((await as(chair).put(row, body({ thirdExaminer: { teacher: s(t3) } }))).status, 400);
    const res = await as(chair).put(row, body());
    assert.deepEqual(res.body.data.progress, { total: 1, complete: 0 });
  });
});

describe("tabulators", () => {
  it("needs two different teachers who are not committee members", async () => {
    const url = `${base}/tabulators`;
    assert.equal((await as(chair).put(url, { tabulator1: s(t1) })).status, 400);
    assert.equal((await as(chair).put(url, { tabulator1: s(t1), tabulator2: s(t1) })).status, 400);
    assert.equal((await as(chair).put(url, { tabulator1: s(t1), tabulator2: s(m1) })).status, 400);
    const res = await as(chair).put(url, { tabulator1: s(t1), tabulator2: s(t2) });
    assert.deepEqual(res.body.data.tabulators.map((t) => t.name), ["T1", "T2"]);
    // The department chairman's edit form cannot change them.
    await as(head).patch(base, { member1: s(t3), tabulator1: null });
    assert.equal((await as(chair).get(`${base}/assignments`)).body.data.tabulators.length, 2);
  });
});

describe("permissions", () => {
  it("lets members read and only the committee chairman write", async () => {
    const url = `${base}/assignments/${s(theory)}`;
    for (const user of [m1, m2, head, outsider]) {
      assert.equal((await as(user).put(url, body())).status, 403);
      assert.equal((await as(user).put(`${base}/tabulators`, { tabulator1: s(t1), tabulator2: s(t2) })).status, 403);
      assert.equal((await as(user).get(`${base}/teachers`)).status, 403);
    }
    for (const user of [chair, m1, m2, head]) assert.equal((await as(user).get(`${base}/assignments`)).status, 200);
    assert.equal((await as(outsider).get(`${base}/assignments`)).status, 403);
    await as(chair).patch(`${base}/status`, { status: "completed" });
    assert.equal((await as(chair).put(url, body())).status, 409);
    assert.equal((await as(m1).get(`${base}/assignments`)).status, 200);
  });

  it("moves write access when the chairman is replaced", async () => {
    await as(head).patch(base, { chairman: s(t3) });
    const url = `${base}/assignments/${s(theory)}`;
    assert.equal((await as(chair).put(url, body())).status, 403);
    assert.equal((await as(chair).get(`${base}/assignments`)).status, 200);
    assert.equal((await as(t3).put(url, body())).status, 200);
  });
});
