import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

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
});

const body = (extra = {}) => ({ firstExaminers: [s(t1)], secondExaminer: s(t2), thirdExaminer: null, ...extra });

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
      body({ firstExaminers: [s(t1), s(t1)] }),
      body({ firstExaminers: [] }),
      body({ secondExaminer: null, thirdExaminer: third }),
      body({ thirdExaminer: { ...third, studentCount: 41 } }),
    ];
    for (const item of bad) assert.equal((await as(chair).put(url, item)).status, 400, JSON.stringify(item));
    assert.equal((await as(chair).put(`${base}/assignments/${s(foreign)}`, body())).status, 404);
    await Teacher.updateOne({ _id: t2._id }, { status: "inactive" });
    assert.equal((await as(chair).put(url, body())).status, 400);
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
