import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, setCourseTeachers, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { default: Proceedings } = await import("../src/models/proceedings.model.js");

let head, chair, m1, m2, tab1, tab2, e1, e2, e3, outsider, inv, course, lab, viva, batch, base, url;
const s = (doc) => String(doc._id);

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  [head, chair, m1, m2, tab1, tab2, e1, e2, e3, outsider] = await Promise.all(
    ["Head", "Chair", "M1", "M2", "Tab1", "Tab2", "E1", "E2", "E3", "Out"].map((n) => makeTeacher(n))
  );
  inv = await Promise.all([1, 2, 3, 4].map((n) => makeTeacher(`Inv${n}`)));
  await makeDepartmentChairman(head);
  course = await Course.create({ course_code: "CSE101", course_name: "A", course_type: "Theory", course_credit: 3 });
  lab = await Course.create({ course_code: "CSE102", course_name: "B", course_type: "Lab", course_credit: 1.5 });
  viva = await Course.create({ course_code: "CSE200", course_name: "V", course_type: "Viva-Voce", course_credit: 1 });
  await SemesterCourse.create({ semester: 1, course_list: [course._id, lab._id, viva._id] });
  batch = await makeBatch("32");
  const res = await as(head).post("/api/committees", committeeBody(batch, [chair, m1, m2]));
  base = `/api/committees/${res.body.data._id}`;
  url = `${base}/proceedings`;
});

async function assign(extra = {}, first = [e1], row = course) {
  assert.equal((await setCourseTeachers(batch, 1, row, first)).status, 200);
  const res = await as(chair).put(`${base}/assignments/${s(row)}`, {
    secondExaminer: s(e2), thirdExaminer: { teacher: s(e3), studentCount: 4 }, ...extra,
  });
  assert.equal(res.status, 200, res.text);
}

// The lab exam runs on two days, three hours each.
async function runExam(day = "2026-01-10") {
  await assign();
  await assign({ thirdExaminer: null }, [e1], lab);
  await as(chair).put(`${base}/tabulators`, { tabulator1: s(tab1), tabulator2: s(tab2) });
  const exams = [["theory", course, day], ["lab", lab, "2026-01-12"], ["lab", lab, "2026-01-13"]];
  for (const [kind, row, date] of exams) {
    const res = await as(chair).post(`${base}/routines/${kind}`, {
      course: s(row), day: date, startTime: "10:00", endTime: "13:00", invigilators: [...inv, e1, ...(kind === "lab" ? [e2] : [])].map(s),
    });
    assert.equal(res.status, 201, res.text);
  }
  for (const kind of ["theory", "lab"]) {
    assert.equal((await as(chair).post(`${base}/routines/${kind}/publish`)).status, 200);
  }
}

const generate = (user = chair, semester = 1) => as(user).post(url, { semester });
const first = (res) => res.body.data.find((row) => row.semester === 1);
const draft = async () => first(await generate()).current;
const rowsOf = (doc, key) => doc.sections.find((section) => section.key === key).rows;

const editBody = (doc, extra = {}, sections = {}) => ({
  revision: doc.revision, university: "U", department: "D", vivaCount: doc.vivaCount,
  sections: { ...Object.fromEntries(doc.sections.map(({ key, rows }) => [key, rows])), stencils: [{ name: "M1", number: "এসটি-১০১" }], ...sections },
  ...extra,
});
const save = (doc, ...rest) => as(chair).put(`${url}/${doc._id}`, editBody(doc, ...rest));

const pdf = (user, id) =>
  as(user).get(`/api/proceedings/${id}/pdf`).buffer(true).parse((res, done) => {
    const parts = [];
    res.on("data", (part) => parts.push(part));
    res.on("end", () => done(null, Buffer.concat(parts)));
  });

async function toVerified() {
  await runExam();
  const doc = first(await save(await draft())).current;
  const res = await as(chair).post(`${url}/${doc._id}/verify`, { revision: doc.revision });
  assert.equal(res.status, 200, res.text);
  return first(res).current;
}

describe("generating", () => {
  it("fills the sections from stored assignments", async () => {
    await runExam();
    const doc = await draft();
    const names = ["Chair", "M1", "M2", "Dr. External"];
    assert.deepEqual(rowsOf(doc, "moderators").map((row) => row.name), names);
    assert.deepEqual(rowsOf(doc, "tabulators"), [{ name: "Tab1" }, { name: "Tab2" }]);
    const practical = rowsOf(doc, "practical");
    assert.equal(practical.length, 6);
    assert.ok(practical.every((row) => row.course === "CSE102" && row.time === "দুইদিন 3 × 2 = 6 ঘণ্টা"));
    assert.equal(doc.vivaCount, "40");
    assert.deepEqual(rowsOf(doc, "viva").map((row) => row.name), names);
    assert.deepEqual(rowsOf(doc, "labCourses"), [{ course: "CSE102", credit: "1.5", name: "E1", students: "40" }]);
    assert.ok(!JSON.stringify(doc).includes("rate"));
  });

  it("explains what is missing and refuses to verify", async () => {
    const doc = await draft();
    const text = doc.problems.join("\n");
    for (const part of [/CSE101 needs a first/, /tabulators/, /CSE102 has no exam/, /university/, /Stencil typing: fill in/]) {
      assert.match(text, part);
    }
    const res = await as(chair).post(`${url}/${doc._id}/verify`, { revision: doc.revision });
    assert.equal(res.status, 409);
  });

  it("waits until the exams are over", async () => {
    await runExam("2099-01-10");
    assert.match((await draft()).problems.join(), /1 exam has not finished yet/);
  });

  it("asks for student counts when teachers share a lab course", async () => {
    await runExam();
    await assign({ thirdExaminer: null }, [e1, outsider], lab);
    assert.match((await draft()).problems.join("\n"), /Practical course exercises: fill in .* \(2 empty\)/);
  });

  it("keeps the committee's two semesters apart", async () => {
    await runExam();
    await draft();
    const res = await generate(chair, 2);
    assert.equal(res.status, 201);
    const second = res.body.data[1];
    assert.equal(second.semester, 2);
    assert.equal(rowsOf(second.current, "practical").length, 0);
    assert.equal(rowsOf(first(res).current, "practical").length, 6);
    assert.equal((await generate(chair, 3)).status, 400);
  });

  it("keeps typed values when generated again", async () => {
    await runExam();
    let doc = await draft();
    const practical = rowsOf(doc, "practical").map((row, i) => (i === 0 ? { ...row, time: "একদিন 2 ঘণ্টা" } : row));
    const misc = [{ description: "x", remark: "" }];
    await save(doc, {}, { practical, misc });
    await as(chair).put(`${base}/tabulators`, { tabulator1: s(tab1), tabulator2: s(outsider) });
    doc = await draft();
    assert.deepEqual(rowsOf(doc, "misc"), misc);
    assert.deepEqual(rowsOf(doc, "practical"), practical);
    assert.deepEqual(rowsOf(doc, "tabulators"), [{ name: "Tab1" }, { name: "Out" }]);
    assert.equal(doc.university, "U");
  });

  it("does not let assigned people be typed over", async () => {
    await runExam();
    const doc = await draft();
    const saved = first(await save(doc, {}, { tabulators: [{ name: "X" }, { name: "Y" }] })).current;
    assert.deepEqual(rowsOf(saved, "tabulators"), [{ name: "Tab1" }, { name: "Tab2" }]);
    assert.equal((await save(saved, {}, { tabulators: [] })).status, 400);
  });

  it("keeps one open document even when generated twice at once", async () => {
    await Promise.all([generate(), generate(), generate()]);
    assert.equal(await Proceedings.countDocuments(), 1);
  });
});

describe("verifying and publishing", () => {
  it("goes draft, verified, published, and edits undo verification", async () => {
    let doc = await toVerified();
    assert.equal(doc.status, "verified");
    doc = first(await save(doc, { department: "D2" })).current;
    assert.equal(doc.status, "draft");
    const early = await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision });
    assert.equal(early.status, 409);
    doc = first(await as(chair).post(`${url}/${doc._id}/verify`, { revision: doc.revision })).current;
    const res = await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision });
    assert.equal(res.status, 200, res.text);
    assert.equal(first(res).progress, "published");
    assert.equal((await as(chair).put(`${url}/${doc._id}`, editBody(doc))).status, 409);
  });

  it("refuses an out-of-date page and changed assignments", async () => {
    const doc = await toVerified();
    const publish = (revision) => as(chair).post(`${url}/${doc._id}/publish`, { revision });
    assert.equal((await publish(doc.revision - 1)).status, 409);
    await assign({ thirdExaminer: null });
    const res = await publish(doc.revision);
    assert.equal(res.status, 409);
    assert.match(res.body.error, /have changed/);
  });

  it("reaches the people involved and nobody else", async () => {
    const doc = await toVerified();
    const involved = [chair, m1, m2, tab1, tab2, e1, e2, e3, ...inv];
    for (const user of [m1, e1, head, outsider]) assert.equal((await pdf(user, doc._id)).status, 403);
    assert.equal((await pdf(chair, doc._id)).status, 200);
    assert.equal(first(await as(m1).get(url)).current, null);

    await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision });
    for (const user of involved) {
      assert.equal((await as(user).get("/api/proceedings")).body.data.length, 1);
      const file = await pdf(user, doc._id);
      assert.equal(file.status, 200);
      assert.equal(file.body.subarray(0, 5).toString(), "%PDF-");
      const inbox = (await as(user).get("/api/notifications")).body;
      assert.ok(inbox.data.some((row) => row.link === "/documents"));
      assert.ok(!JSON.stringify(inbox).includes(s(outsider)) && !("to" in inbox.data[0]));
    }
    assert.equal((await as(outsider).get("/api/proceedings")).body.data.length, 0);
    assert.equal((await as(outsider).get("/api/notifications")).body.data.length, 0);
    assert.equal((await pdf(outsider, doc._id)).status, 403);

    // The published file never changes, and a correction is a new version.
    const before = (await pdf(e1, doc._id)).body;
    const next = first(await generate());
    assert.equal(next.current.version, 2);
    assert.equal(next.current.university, "U");
    assert.equal(next.published.length, 1);
    assert.ok(before.equals((await pdf(e1, doc._id)).body));
  });

  it("is only for the committee chairman, before the committee is inactive", async () => {
    const doc = await toVerified();
    const body = { revision: doc.revision };
    for (const user of [m1, head, e1, outsider]) {
      assert.equal((await generate(user)).status, 403);
      assert.equal((await as(user).put(`${url}/${doc._id}`, editBody(doc))).status, 403);
      assert.equal((await as(user).post(`${url}/${doc._id}/verify`, body)).status, 403);
      assert.equal((await as(user).post(`${url}/${doc._id}/publish`, body)).status, 403);
    }
    await as(chair).patch(`${base}/status`, { status: "completed" });
    assert.equal((await generate()).status, 201);
    await as(chair).patch(`${base}/status`, { status: "inactive" });
    assert.equal((await generate()).status, 409);
  });
});
