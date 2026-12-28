import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { default: Routine } = await import("../src/models/routine.model.js");
const { default: PDFDocument } = await import("pdfkit");
const { getRoutineCopy } = await import("../src/services/routine.service.js");
const { renderRoutine } = await import("../src/services/routinePdf.js");

let head, chairA, chairB, pool, baseA, baseB, c1, c2, lab, b32;
const s = (doc) => String(doc._id);
const ids = (from, to) => pool.slice(from, to).map(s);

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  [head, chairA, chairB] = await Promise.all(["Head", "ChairA", "ChairB"].map((n) => makeTeacher(n)));
  pool = await Promise.all(Array.from({ length: 16 }, (_, i) => makeTeacher(`T${i}`)));
  await makeDepartmentChairman(head);
  [c1, c2, lab] = await Course.create([
    { course_code: "CSE101", course_name: "A", course_type: "Theory", course_credit: 3 },
    { course_code: "CSE103", course_name: "B", course_type: "Theory", course_credit: 3 },
    { course_code: "CSE102", course_name: "L", course_type: "Lab", course_credit: 1 },
  ]);
  await SemesterCourse.create({ semester: 1, course_list: [c1, c2, lab].map((c) => c._id) });
  const make = async (batch, chair, members) => {
    const res = await as(head).post("/api/committees", committeeBody(batch, [chair, ...members]));
    assert.equal(res.status, 201, res.text);
    return `/api/committees/${res.body.data._id}`;
  };
  b32 = await makeBatch("32");
  baseA = await make(b32, chairA, [pool[12], pool[13]]);
  baseB = await make(await makeBatch("34"), chairB, [pool[14], pool[15]]);
});

const exam = (extra = {}) => ({
  course: s(c1), day: "2027-01-10", startTime: "10:00", endTime: "13:00", invigilators: ids(0, 5), ...extra,
});
const theory = (base) => `${base}/routines/theory`;

describe("invigilator conflicts", () => {
  it("blocks any overlap across batches and across theory and lab", async () => {
    let res = await as(chairA).post(theory(baseA), exam());
    assert.equal(res.status, 201, res.text);
    for (const [startTime, endTime] of [["10:00", "13:00"], ["12:59", "15:00"], ["09:00", "10:01"], ["11:00", "12:00"], ["09:00", "14:00"]]) {
      res = await as(chairB).post(theory(baseB), exam({ startTime, endTime, invigilators: [s(pool[4]), s(pool[7])] }));
      assert.equal(res.status, 409, `${startTime}-${endTime}`);
      assert.match(res.body.error, /T4 already has a duty.*CSE101, batch 32, 2027-01-10 10:00-13:00/);
      assert.doesNotMatch(res.body.error, /T7/);
    }
    res = await as(chairB).post(`${baseB}/routines/lab`, exam({ course: s(lab) }));
    assert.equal(res.status, 409);
    assert.equal(await Routine.countDocuments(), 1);
  });

  it("allows back-to-back duties, other days and other teachers", async () => {
    await as(chairA).post(theory(baseA), exam());
    for (const extra of [
      { startTime: "13:00", endTime: "16:00" },
      { course: s(c2), day: "2027-01-11" },
    ]) assert.equal((await as(chairB).post(theory(baseB), exam(extra))).status, 201);
    assert.equal((await as(chairA).post(theory(baseA), exam({ course: s(c2), invigilators: ids(5, 10) }))).status, 201);
  });

  it("checks edits too, and leaves the exam unchanged when refused", async () => {
    await as(chairA).post(theory(baseA), exam());
    const mine = (await as(chairB).post(theory(baseB), exam({ day: "2027-01-12" }))).body.data.routines[0];
    const url = `${baseB}/routines/${mine._id}`;
    assert.equal((await as(chairB).put(url, exam())).status, 409);
    const [row] = (await as(chairB).get(theory(baseB))).body.data.routines;
    assert.equal(row.day, "2027-01-12");
    // Moving an exam within its own time does not clash with itself.
    assert.equal((await as(chairB).put(url, exam({ day: "2027-01-12", startTime: "11:00" }))).status, 200);
  });

  it("never lets two simultaneous saves both take the same teacher", async () => {
    for (let round = 0; round < 8; round += 1) {
      await Routine.deleteMany({});
      const results = await Promise.all([
        as(chairA).post(theory(baseA), exam()),
        as(chairB).post(theory(baseB), exam()),
      ]);
      const saved = results.filter((r) => r.status === 201).length;
      assert.ok(saved <= 1);
      assert.equal(await Routine.countDocuments(), saved);
    }
  });

  it("tells the chairman who is busy", async () => {
    await as(chairA).post(theory(baseA), exam());
    const res = await as(chairB).post(`${baseB}/invigilators`, { day: "2027-01-10", startTime: "12:00", endTime: "14:00" });
    const busy = res.body.data.filter((t) => t.busy).map((t) => t.name).sort();
    assert.deepEqual(busy, ["T0", "T1", "T2", "T3", "T4"]);
  });
});

describe("publishing", () => {
  it("needs enough invigilators, and hides drafts from teachers until then", async () => {
    const draft = (await as(chairA).post(theory(baseA), exam({ invigilators: ids(0, 4) }))).body.data.routines[0];
    let res = await as(chairA).post(`${theory(baseA)}/publish`);
    assert.equal(res.status, 409);
    assert.match(res.body.error, /CSE101 has 4 invigilators but needs 5-6/);
    await as(chairA).put(`${baseA}/routines/${draft._id}`, exam());

    const duties = async () => (await as(pool[0]).get("/api/me/duties")).body.data.length;
    const roles = async () => (await as(pool[0]).get("/api/me")).body.roles;
    assert.equal(await duties(), 0);
    assert.ok(!(await roles()).includes("invigilator"));
    res = await as(chairA).post(`${theory(baseA)}/publish`);
    assert.equal(res.status, 200, res.text);
    assert.equal(await duties(), 1);
    assert.ok((await roles()).includes("invigilator"));
    assert.equal((await as(pool[0]).get("/api/me/duties")).body.data[0].time, "10:00-13:00");
    assert.equal((await as(chairA).put(`${baseA}/routines/${draft._id}`, exam({ invigilators: ids(0, 4) }))).status, 400);
    assert.equal((await as(chairA).post(`${theory(baseA)}/publish`)).status, 409);
  });

  it("publishes theory and lab separately", async () => {
    await as(chairA).post(theory(baseA), exam());
    await as(chairA).post(`${baseA}/routines/lab`, exam({ course: s(lab), day: "2027-01-20", invigilators: ids(0, 6) }));
    await as(chairA).post(`${baseA}/routines/lab/publish`);
    assert.equal((await as(chairA).get(theory(baseA))).body.data.routines[0].status, "draft");
    assert.equal((await as(chairA).get(`${baseA}/routines/lab`)).body.data.routines[0].status, "published");
  });

  it("keeps published exams that have started, and lets others be deleted", async () => {
    const old = (await as(chairA).post(theory(baseA), exam({ day: "2026-01-10" }))).body.data.routines[0];
    await as(chairA).post(`${theory(baseA)}/publish`);
    assert.equal((await as(chairA).del(`${baseA}/routines/${old._id}`)).status, 409);
    const rows = (await as(chairA).post(theory(baseA), exam({ course: s(c2) }))).body.data.routines;
    assert.equal((await as(chairA).del(`${baseA}/routines/${rows[1]._id}`)).status, 200);
  });
});

describe("input and permissions", () => {
  it("rejects bad input", async () => {
    const bad = [
      { endTime: "10:00" }, { endTime: "09:00" }, { startTime: "25:00" }, { day: "2027-02-30" },
      { invigilators: ids(0, 7) }, { invigilators: [s(pool[0]), s(pool[0])] }, { course: s(lab) },
    ];
    for (const extra of bad) {
      const res = await as(chairA).post(theory(baseA), exam(extra));
      assert.equal(res.status, 400, JSON.stringify(extra));
    }
    assert.equal((await as(chairA).post(`${baseA}/routines/other`, exam())).status, 400);
    await as(chairA).post(theory(baseA), exam());
    assert.equal((await as(chairA).post(theory(baseA), exam({ day: "2027-02-01" }))).status, 409);
  });

  it("is read-only for members and closed to everyone else", async () => {
    const row = (await as(chairA).post(theory(baseA), exam())).body.data.routines[0];
    const member = pool[12];
    for (const user of [member, head, chairB, pool[0]]) {
      const calls = [
        as(user).post(theory(baseA), exam({ course: s(c2) })),
        as(user).put(`${baseA}/routines/${row._id}`, exam()),
        as(user).del(`${baseA}/routines/${row._id}`),
        as(user).post(`${theory(baseA)}/publish`),
        as(user).post(`${baseA}/invigilators`, { day: "2027-01-10", startTime: "10:00", endTime: "11:00" }),
      ];
      for (const call of calls) assert.equal((await call).status, 403);
    }
    assert.equal((await as(member).get(theory(baseA))).status, 200);
    assert.equal((await as(pool[0]).get(theory(baseA))).status, 403);
    // A chairman cannot reach another committee's exam through their own.
    assert.equal((await as(chairB).put(`${baseB}/routines/${row._id}`, exam())).status, 404);
    assert.equal((await as(chairB).del(`${baseB}/routines/${row._id}`)).status, 404);
  });
});

describe("PDF copies", () => {
  const copyUrl = (copy, kind = "theory", semester = 1) => `/api/routines/${s(b32)}/${semester}/${kind}/${copy}`;
  const inbox = async (user) => (await as(user).get("/api/notifications")).body.data;

  it("exist only for published exams, for the invigilators and the committee", async () => {
    await as(chairA).post(theory(baseA), exam());
    assert.equal((await as(chairA).get(copyUrl("student"))).status, 404);
    await as(chairA).post(`${theory(baseA)}/publish`);
    for (const user of [chairA, pool[12], pool[0]]) {
      for (const copy of ["invigilator", "student"]) {
        const res = await as(user).get(copyUrl(copy));
        assert.equal(res.status, 200);
        assert.equal(res.headers["content-type"], "application/pdf");
        assert.equal(res.body.subarray(0, 5).toString(), "%PDF-");
      }
    }
    for (const user of [chairB, pool[7]]) assert.equal((await as(user).get(copyUrl("invigilator"))).status, 404);
    assert.equal((await as(chairA).get(copyUrl("invigilator", "lab"))).status, 404);
    assert.equal((await as(chairA).get(copyUrl("invigilator", "theory", 2))).status, 404);
    assert.equal((await as(chairA).get(copyUrl("other"))).status, 400);
    assert.equal((await as({ _id: "000000000000000000000000" }).get(copyUrl("student"))).status, 401);
  });

  it("name the invigilators only on their own copy, and leave drafts out", async () => {
    await as(chairA).post(theory(baseA), exam());
    await as(chairA).post(`${theory(baseA)}/publish`);
    await as(chairA).post(theory(baseA), exam({ course: s(c2), day: "2027-01-12" }));
    const { exams } = await getRoutineCopy({ session: s(b32), semester: 1, kind: "theory" }, s(pool[0]));
    assert.deepEqual(exams.map((row) => row.course.course_code), ["CSE101"]);

    // Watches every text the renderer writes.
    const written = async (copy) => {
      const { text } = PDFDocument.prototype;
      const seen = [];
      PDFDocument.prototype.text = function spy(value, ...rest) {
        seen.push(value);
        return text.call(this, value, ...rest);
      };
      try {
        await renderRoutine({ copy, kind: "theory", semester: 1, batch: "32", session: "S-32", exams, updatedAt: new Date() });
      } finally {
        PDFDocument.prototype.text = text;
      }
      return seen.join("|");
    };
    assert.match(await written("invigilator"), /CSE101[\s\S]*T0, T1, T2, T3, T4/);
    const student = await written("student");
    assert.match(student, /CSE101/);
    assert.doesNotMatch(student, /T0|পরিদর্শক/);
  });

  it("reach new invigilators when a published exam changes", async () => {
    const [row] = (await as(chairA).post(theory(baseA), exam())).body.data.routines;
    const url = `${baseA}/routines/${row._id}`;
    await as(chairA).put(url, exam({ startTime: "11:00" }));
    assert.equal((await inbox(pool[0])).length, 0); // Still a draft.
    await as(chairA).post(`${theory(baseA)}/publish`);
    assert.match((await inbox(pool[0]))[0].body, /Invigilator Copy/);

    await as(chairA).put(url, exam({ startTime: "11:00" }));
    assert.equal((await inbox(pool[0])).length, 1); // Nothing changed.
    await as(chairA).put(url, exam({ startTime: "11:00", invigilators: ids(1, 6) }));
    assert.match((await inbox(pool[5]))[0].title, /Changed/);
    assert.match((await inbox(pool[0]))[0].title, /Removed/);
    assert.equal((await as(pool[0]).get(copyUrl("invigilator"))).status, 404);
    assert.equal((await as(pool[5]).get(copyUrl("invigilator"))).status, 200);

    await as(chairA).del(url);
    assert.match((await inbox(pool[5]))[0].title, /Removed/);
  });
});
