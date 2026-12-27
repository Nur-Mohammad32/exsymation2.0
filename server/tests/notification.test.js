import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, asAdmin, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { DUTIES } = await import("../src/config/duties.js");

const RATES = "/api/admin/payment-rates";
let head, chair, m1, m2, outsider;
const s = (doc) => String(doc._id);

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  [head, chair, m1, m2, outsider] = await Promise.all(["Head", "Chair", "M1", "M2", "Out"].map((n) => makeTeacher(n)));
  await makeDepartmentChairman(head);
});

describe("payment rates", () => {
  it("start empty and belong to the admin", async () => {
    const admin = await asAdmin();
    assert.ok((await admin.get(RATES)).body.data.every((row) => row.rate === null));
    const rates = Object.keys(DUTIES).map((duty) => ({ duty, unit: DUTIES[duty].units.at(-1), rate: 10.1 }));
    assert.equal((await admin.put(RATES, { rates })).status, 200);
    const saved = (await admin.get(RATES)).body.data;
    assert.ok(saved.every((row) => row.rate === 10.1 && row.unit === DUTIES[row.duty].units.at(-1)));
    for (const user of [head, chair, outsider]) {
      assert.equal((await as(user).get(RATES)).status, 401);
      assert.equal((await as(user).put(RATES, { rates })).status, 401);
    }
  });

  it("reject bad input", async () => {
    const admin = await asAdmin();
    for (const row of [
      { duty: "tabulator", unit: "exam", rate: 1 },
      { duty: "tabulator", unit: "person", rate: -1 },
      { duty: "tabulator", unit: "person", rate: 1.234 },
      { duty: "other", unit: "person", rate: 1 },
    ]) assert.equal((await admin.put(RATES, { rates: [row] })).status, 400);
  });
});

describe("notifications", () => {
  it("reach the invigilators when a routine is published, and only they can read them", async () => {
    const inv = await Promise.all([1, 2, 3, 4, 5].map((n) => makeTeacher(`Inv${n}`)));
    const course = await Course.create({ course_code: "CSE101", course_name: "A", course_type: "Theory", course_credit: 3 });
    await SemesterCourse.create({ semester: 1, course_list: [course._id] });
    const res = await as(head).post("/api/committees", committeeBody(await makeBatch("32"), [chair, m1, m2]));
    const url = `/api/committees/${res.body.data._id}/routines/theory`;
    await as(chair).post(url, { course: s(course), day: "2027-01-10", startTime: "10:00", endTime: "13:00", invigilators: inv.map(s) });
    assert.equal((await as(inv[0]).get("/api/notifications")).body.unread, 0);
    assert.equal((await as(chair).post(`${url}/publish`)).status, 200);

    const { data, unread } = (await as(inv[0]).get("/api/notifications")).body;
    assert.equal(unread, 1);
    assert.ok(!("to" in data[0]));
    assert.equal((await as(outsider).get("/api/notifications")).body.data.length, 0);
    const read = `/api/notifications/${data[0]._id}/read`;
    assert.equal((await as(outsider).patch(read)).status, 404);
    assert.equal((await as(inv[0]).patch(read)).status, 200);
    assert.equal((await as(inv[0]).get("/api/notifications")).body.unread, 0);
    assert.equal((await as(inv[1]).get("/api/notifications")).body.unread, 1);
  });
});
