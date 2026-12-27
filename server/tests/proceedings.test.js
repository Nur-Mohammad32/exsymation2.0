import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { default: Proceedings } = await import("../src/models/proceedings.model.js");
const { DUTIES } = await import("../src/config/duties.js");

let head, chair, m1, m2, tab1, tab2, e1, e2, e3, outsider, inv, course, base, url;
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
  await SemesterCourse.create({ semester: 1, course_list: [course._id] });
  const res = await as(head).post("/api/committees", committeeBody(await makeBatch("32"), [chair, m1, m2]));
  base = `/api/committees/${res.body.data._id}`;
  url = `${base}/proceedings`;
});

async function assign(extra = {}) {
  const res = await as(chair).put(`${base}/assignments/${s(course)}`, {
    firstExaminers: [s(e1)], secondExaminer: s(e2), thirdExaminer: { teacher: s(e3), studentCount: 4 }, ...extra,
  });
  assert.equal(res.status, 200, res.text);
}

// E1 also invigilates, so one person has two kinds of duty.
async function runExam(day = "2026-01-10") {
  await assign();
  await as(chair).put(`${base}/tabulators`, { tabulator1: s(tab1), tabulator2: s(tab2) });
  await as(chair).post(`${base}/routines/theory`, {
    course: s(course), day, startTime: "10:00", endTime: "13:00", invigilators: [...inv, e1].map(s),
  });
  assert.equal((await as(chair).post(`${base}/routines/theory/publish`)).status, 200);
}

function setRates() {
  const rates = Object.keys(DUTIES).map((duty) => ({ duty, unit: DUTIES[duty].units.at(-1), rate: 10.1 }));
  return as(head).put("/api/remunerations/rates", { rates });
}

const editBody = (doc, extra = {}) => ({
  revision: doc.revision, university: "U", department: "D", remarks: "",
  lines: doc.lines.map(({ _id, quantity, rate }) => ({ _id, quantity, rate })), ...extra,
});

const pdf = (user, id) =>
  as(user).get(`/api/proceedings/${id}/pdf`).buffer(true).parse((res, done) => {
    const parts = [];
    res.on("data", (part) => parts.push(part));
    res.on("end", () => done(null, Buffer.concat(parts)));
  });

async function toVerified() {
  await runExam();
  await setRates();
  let doc = (await as(chair).post(url)).body.data.current;
  doc = (await as(chair).put(`${url}/${doc._id}`, editBody(doc))).body.data.current;
  const res = await as(chair).post(`${url}/${doc._id}/verify`, { revision: doc.revision });
  assert.equal(res.status, 200, res.text);
  return res.body.data.current;
}

describe("payment rates", () => {
  it("start empty and belong to the department chairman", async () => {
    assert.ok((await as(head).get("/api/remunerations/rates")).body.data.every((row) => row.rate === null));
    assert.equal((await setRates()).status, 200);
    for (const user of [chair, m1, outsider]) {
      assert.equal((await as(user).get("/api/remunerations/rates")).status, 403);
      assert.equal((await as(user).put("/api/remunerations/rates", { rates: [] })).status, 403);
    }
    for (const row of [
      { duty: "tabulator", unit: "exam", rate: 1 },
      { duty: "tabulator", unit: "person", rate: -1 },
      { duty: "tabulator", unit: "person", rate: 1.234 },
      { duty: "other", unit: "person", rate: 1 },
    ]) assert.equal((await as(head).put("/api/remunerations/rates", { rates: [row] })).status, 400);
  });
});

describe("generating", () => {
  it("builds every duty from stored assignments with the right quantities", async () => {
    await runExam();
    await setRates();
    const { current } = (await as(chair).post(url)).body.data;
    const rows = current.lines.map((line) => `${line.duty}|${line.name}|${line.quantity}`).sort();
    assert.deepEqual(rows, [
      "committeeChairman|Chair|40", "externalMember|Dr. External|40", "firstExaminer|E1|40",
      "internalMember|M1|40", "internalMember|M2|40", "secondExaminer|E2|40", "tabulator|Tab1|40",
      "tabulator|Tab2|40", "theoryInvigilator|E1|1", "theoryInvigilator|Inv1|1", "theoryInvigilator|Inv2|1",
      "theoryInvigilator|Inv3|1", "theoryInvigilator|Inv4|1", "thirdExaminer|E3|4",
    ]);
  });

  it("explains what is missing and refuses to verify", async () => {
    const { current } = (await as(chair).post(url)).body.data;
    const text = current.problems.join("\n");
    for (const part of [/CSE101 needs a first/, /tabulators/, /no exam/, /university/, /Enter a rate/]) {
      assert.match(text, part);
    }
    const res = await as(chair).post(`${url}/${current._id}/verify`, { revision: current.revision });
    assert.equal(res.status, 409);
  });

  it("waits until the exams are over", async () => {
    await runExam("2099-01-10");
    const { current } = (await as(chair).post(url)).body.data;
    assert.match(current.problems.join(), /1 exam has not finished yet/);
  });

  it("asks for script counts when a course has joint first examiners", async () => {
    await runExam();
    await setRates();
    await assign({ firstExaminers: [s(e1), s(outsider)] });
    const { current } = (await as(chair).post(url)).body.data;
    assert.match(current.problems.join("\n"), /quantity for E1, First Examiner CSE101/);
  });

  it("keeps one open document even when generated twice at once", async () => {
    await Promise.all([as(chair).post(url), as(chair).post(url), as(chair).post(url)]);
    assert.equal(await Proceedings.countDocuments(), 1);
  });
});

describe("verifying and publishing", () => {
  it("goes draft, verified, published, and edits undo verification", async () => {
    let doc = await toVerified();
    assert.equal(doc.status, "verified");
    doc = (await as(chair).put(`${url}/${doc._id}`, editBody(doc, { remarks: "x" }))).body.data.current;
    assert.equal(doc.status, "draft");
    const early = await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision });
    assert.equal(early.status, 409);
    doc = (await as(chair).post(`${url}/${doc._id}/verify`, { revision: doc.revision })).body.data.current;
    const res = await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.data.progress, "published");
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
    assert.equal((await as(m1).get(url)).body.data.current, null);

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
    await as(head).put("/api/remunerations/rates", { rates: [{ duty: "tabulator", unit: "person", rate: 999 }] });
    const next = (await as(chair).post(url)).body.data;
    assert.equal(next.current.version, 2);
    assert.equal(next.current.university, "U");
    assert.equal(next.published.length, 1);
    assert.ok(before.equals((await pdf(e1, doc._id)).body));
  });

  it("is only for the committee chairman, before the committee is inactive", async () => {
    const doc = await toVerified();
    const body = { revision: doc.revision };
    for (const user of [m1, head, e1, outsider]) {
      assert.equal((await as(user).post(url)).status, 403);
      assert.equal((await as(user).put(`${url}/${doc._id}`, editBody(doc))).status, 403);
      assert.equal((await as(user).post(`${url}/${doc._id}/verify`, body)).status, 403);
      assert.equal((await as(user).post(`${url}/${doc._id}/publish`, body)).status, 403);
    }
    await as(chair).patch(`${base}/status`, { status: "completed" });
    assert.equal((await as(chair).post(url)).status, 201);
    await as(chair).patch(`${base}/status`, { status: "inactive" });
    assert.equal((await as(chair).post(url)).status, 409);
  });
});

describe("notifications", () => {
  it("can be read only by their recipient", async () => {
    await runExam();
    const { data, unread } = (await as(inv[0]).get("/api/notifications")).body;
    assert.equal(unread, 1);
    const read = `/api/notifications/${data[0]._id}/read`;
    assert.equal((await as(outsider).patch(read)).status, 404);
    assert.equal((await as(inv[0]).patch(read)).status, 200);
    assert.equal((await as(inv[0]).get("/api/notifications")).body.unread, 0);
    assert.equal((await as(inv[1]).get("/api/notifications")).body.unread, 1);
  });
});
