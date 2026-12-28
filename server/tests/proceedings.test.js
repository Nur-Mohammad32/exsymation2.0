import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { as, asAdmin, setCourseTeachers, clearDb, committeeBody, makeBatch, makeDepartmentChairman, makeTeacher, startDb, stopDb } from "./helpers.js";

const { default: Course } = await import("../src/models/course.model.js");
const { default: SemesterCourse } = await import("../src/models/semesterCourse.model.js");
const { default: Bill } = await import("../src/models/bill.model.js");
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
  sections: { ...Object.fromEntries(doc.sections.map(({ key, rows }) => [key, rows])), stencils: [{ teacher: s(m1), name: "M1", number: "এসটি-১০১" }], ...sections },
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
    assert.deepEqual(rowsOf(doc, "tabulators"), [{ teacher: s(tab1), name: "Tab1" }, { teacher: s(tab2), name: "Tab2" }]);
    const practical = rowsOf(doc, "practical");
    assert.equal(practical.length, 6);
    assert.ok(practical.every((row) => row.course === "CSE102" && row.time === "দুইদিন 3 × 2 = 6 ঘণ্টা"));
    assert.equal(doc.vivaCount, "40");
    assert.deepEqual(rowsOf(doc, "viva").map((row) => row.name), names);
    assert.deepEqual(rowsOf(doc, "labCourses"), [{ course: "CSE102", credit: "1.5", teacher: s(e1), name: "E1", students: "40" }]);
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
    assert.deepEqual(rowsOf(doc, "tabulators").map((row) => row.name), ["Tab1", "Out"]);
    assert.equal(doc.university, "U");
  });

  it("does not let assigned people be typed over", async () => {
    await runExam();
    const doc = await draft();
    const saved = first(await save(doc, {}, { tabulators: [{ name: "X" }, { name: "Y" }] })).current;
    assert.deepEqual(rowsOf(saved, "tabulators"), rowsOf(doc, "tabulators"));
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
    await as(chair).put(`${base}/tabulators`, { tabulator1: s(tab1), tabulator2: s(outsider) });
    const res = await publish(doc.revision);
    assert.equal(res.status, 409);
    assert.match(res.body.error, /have changed/);
  });

  it("reaches the teachers it names, once each, and nobody else", async () => {
    const doc = await toVerified();
    const involved = [chair, m1, m2, tab1, tab2, e1, e2, ...inv];
    assert.deepEqual(doc.recipients.map((row) => row._id).sort(), involved.map(s).sort());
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
      const sent = inbox.data.filter((row) => row.link === `/documents?open=${doc._id}`);
      assert.equal(sent.length, 1);
      assert.ok(!JSON.stringify(inbox).includes(s(outsider)) && !("to" in inbox.data[0]));
    }
    // E3 is only the third examiner and Head only the Department Chairman: neither is named.
    for (const user of [outsider, e3, head]) {
      assert.equal((await as(user).get("/api/proceedings")).body.data.length, 0);
      assert.ok(!JSON.stringify((await as(user).get("/api/notifications")).body).includes(doc._id));
      assert.equal((await pdf(user, doc._id)).status, 403);
      assert.equal((await as(user).post(`/api/proceedings/${doc._id}/bill`)).status, 404);
    }
    assert.equal(first(await as(head).get(url)).published.length, 0);

    // The published file never changes, and a correction is a new version.
    const before = (await pdf(e1, doc._id)).body;
    const next = first(await generate());
    assert.equal(next.current.version, 2);
    assert.equal(next.current.university, "U");
    assert.equal(next.published.length, 1);
    assert.ok(before.equals((await pdf(e1, doc._id)).body));
  });

  it("sends to a teacher added by hand, and leaves out a removed one", async () => {
    await runExam();
    let doc = await draft();
    // Named under another spelling, still linked to the account.
    const moderators = [{ teacher: s(outsider), name: "অধ্যাপক আউট" }, { teacher: "", name: "Guest" }];
    doc = first(await save(doc, {}, { moderators, viva: [], stencils: [] })).current;
    const names = doc.recipients.map((row) => row.name);
    assert.ok(names.includes("Out") && !names.includes("M1") && !names.includes("Chair"));
    const wrong = await save(doc, {}, { moderators: [{ teacher: s(course), name: "X" }] });
    assert.equal(wrong.status, 400);
    doc = first(await as(chair).post(`${url}/${doc._id}/verify`, { revision: doc.revision })).current;
    assert.equal((await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision })).status, 200);
    // M1 is on the committee but no longer named. The chairman prepared it, so keeps access.
    assert.equal((await pdf(m1, doc._id)).status, 403);
    assert.equal(first(await as(m1).get(url)).published.length, 0);
    assert.equal((await pdf(chair, doc._id)).status, 200);
    assert.equal((await as(chair).post(`/api/proceedings/${doc._id}/bill`)).status, 404);
    assert.equal((await pdf(outsider, doc._id)).status, 200);
  });

  it("updates a draft made before names were linked to accounts", async () => {
    await runExam();
    const doc = await draft();
    const stored = await Proceedings.findById(doc._id).lean();
    const strip = (row) => {
      const copy = { ...row };
      delete copy.teacher;
      return copy;
    };
    const names = (people) => people.map((person) => person.name);
    const { snapshot } = stored;
    await Proceedings.collection.updateOne({ _id: stored._id }, { $set: {
      sourceHash: "old",
      sections: {
        ...Object.fromEntries(Object.entries(stored.sections).map(([key, rows]) => [key, rows.map(strip)])),
        stencils: [{ name: "M1", number: "7" }],
      },
      snapshot: {
        ...snapshot, members: names(snapshot.members), tabulators: names(snapshot.tabulators),
        courses: snapshot.courses.map(({ teachers, ...row }) => ({ ...row, first: names(teachers) })),
        exams: snapshot.exams.map((row) => ({ ...row, invigilators: names(row.invigilators) })),
      },
    } });
    assert.equal((await save(doc)).status, 409);
    const fresh = await draft();
    assert.deepEqual(rowsOf(fresh, "stencils"), [{ teacher: s(m1), name: "M1", number: "7" }]);
    assert.deepEqual(rowsOf(fresh, "practical"), rowsOf(doc, "practical"));
    assert.equal(fresh.recipients.length, doc.recipients.length);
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

describe("bills", () => {
  const send = async () => {
    const doc = await toVerified();
    assert.equal((await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision })).status, 200);
    return doc;
  };
  const setRates = async (rates) =>
    assert.equal((await (await asAdmin()).put("/api/admin/payment-rates", { rates })).status, 200);
  const bill = (user, doc) => as(user).post(`/api/proceedings/${doc._id}/bill`);

  it("lists the teacher's own duties at the admin's rates", async () => {
    const doc = await send();
    await setRates([
      { duty: "labInvigilator", unit: "exam", rate: 100.5 },
      { duty: "labCourseTeacher", unit: "student", rate: 2 },
      { duty: "tabulator", unit: "person", rate: 500 },
    ]);
    const { data } = (await bill(e1, doc)).body;
    // e1 also set and marked the written paper, whose rates are still empty.
    assert.deepEqual(data.items.map((row) => [row.row, row.quantity, row.rate, row.amount]), [
      ["questions", 1, null, null], ["scripts", 1, null, null], ["practical", 2, 100.5, 201], ["labCourses", 40, 2, 80],
    ]);
    assert.equal(data.total, 281);
    assert.equal(data.complete, false);
    assert.equal((await bill(tab1, doc)).body.data.total, 500);
  });

  it("shows a missing rate as missing, and refreshes the same bill", async () => {
    const doc = await send();
    const before = (await bill(tab1, doc)).body.data;
    assert.deepEqual([before.items[0].rate, before.items[0].amount, before.complete], [null, null, false]);
    await setRates([{ duty: "tabulator", unit: "person", rate: 9 }]);
    const after = (await bill(tab1, doc)).body.data;
    assert.equal(after._id, before._id);
    assert.equal(after.total, 9);
    const { data } = (await as(tab1).get("/api/proceedings")).body;
    assert.equal(data[0].bill, before._id);
  });

  it("fills in the university's form", async () => {
    const doc = await send();
    const details = { nameBangla: "সভাপতি", designation: "অধ্যাপক", address: "সাভার, ঢাকা" };
    const admin = await asAdmin();
    assert.equal((await admin.patch(`/api/admin/teachers/${s(chair)}`, details)).status, 200);
    const [mine, chaired] = [(await bill(e1, doc)).body.data, (await bill(chair, doc)).body.data];
    assert.deepEqual(mine.items[0].cells, { department: "CSE", course: "CSE101", hours: "3 ঘণ্টা" });
    assert.equal(mine.items[1].cells.copies, "40 টি");
    assert.equal(mine.items[2].cells.members, "দুইদিন 3 × 2 = 6 ঘণ্টা");
    assert.equal(mine.header.chairman, "সভাপতি");
    assert.deepEqual([chaired.header.designation, chaired.header.address], ["অধ্যাপক", "সাভার, ঢাকা"]);
    assert.deepEqual(chaired.items.map((row) => row.row), ["moderators", "viva", "chairman"]);
  });

  it("prints details that only the admin can enter or change", async () => {
    const details = { nameBangla: "নতুন শিক্ষক", designation: "প্রভাষক", address: "সাভার, ঢাকা" };
    const admin = await asAdmin();
    const body = { name: "New", email: "new@example.com", tempPassword: "Password123", ...details };
    const { id } = (await admin.post("/api/admin/teachers", body)).body;
    const url = `/api/admin/teachers/${id}`;
    assert.equal((await admin.patch(url, { designation: "সহকারী অধ্যাপক" })).body.data.nameBangla, "নতুন শিক্ষক");
    const listed = (await admin.get("/api/admin/teachers")).body.teachers.find((row) => row.id === id);
    assert.deepEqual([listed.designation, listed.address], ["সহকারী অধ্যাপক", "সাভার, ঢাকা"]);
    assert.equal((await admin.patch(url, {})).status, 400);
    assert.equal((await admin.patch("/api/admin/teachers/nope", details)).status, 404);

    assert.equal((await as(chair).patch(`/api/admin/teachers/${s(chair)}`, details)).status, 401);
    assert.equal((await as(chair).patch("/api/me/profile", { designation: "অধ্যাপক" })).status, 400);
    const own = (await as(chair).patch("/api/me/profile", { phone: "017", designation: "অধ্যাপক" })).body.data;
    assert.deepEqual([own.phone, own.designation, own.email], ["017", null, chair.email]);
  });

  it("hides a bill made with an older form until it is generated again", async () => {
    const doc = await send();
    const mine = (await bill(tab1, doc)).body.data;
    await Bill.updateOne({ _id: mine._id }, { template: "sample-1" });
    assert.equal((await as(tab1).get("/api/remunerations")).body.data.length, 0);
    assert.equal((await as(tab1).get(`/api/remunerations/${mine._id}/pdf`)).status, 404);
    assert.equal((await bill(tab1, doc)).body.data._id, mine._id);
    assert.equal((await as(tab1).get("/api/remunerations")).body.data.length, 1);
  });

  it("is private to its teacher", async () => {
    const doc = await send();
    const mine = (await bill(tab1, doc)).body.data;
    const file = await as(tab1).get(`/api/remunerations/${mine._id}/pdf`).buffer(true).parse((res, done) => {
      const parts = [];
      res.on("data", (part) => parts.push(part));
      res.on("end", () => done(null, Buffer.concat(parts)));
    });
    assert.equal(file.body.subarray(0, 5).toString(), "%PDF-");
    for (const user of [tab2, chair, head]) {
      assert.equal((await as(user).get(`/api/remunerations/${mine._id}/pdf`)).status, 404);
      assert.equal((await as(user).get("/api/remunerations")).body.data.length, 0);
    }
  });

  it("is not made from a draft or a replaced version", async () => {
    const doc = await toVerified();
    assert.equal((await bill(tab1, doc)).status, 404);
    await as(chair).post(`${url}/${doc._id}/publish`, { revision: doc.revision });
    let next = await draft();
    next = first(await as(chair).post(`${url}/${next._id}/verify`, { revision: next.revision })).current;
    assert.equal((await bill(tab1, doc)).status, 201);
    assert.equal((await as(chair).post(`${url}/${next._id}/publish`, { revision: next.revision })).status, 200);
    assert.equal((await bill(tab1, doc)).status, 409);
    assert.equal((await bill(tab1, next)).status, 201);
    const { data } = (await as(tab1).get("/api/proceedings")).body;
    assert.deepEqual(data.map((row) => [row.version, row.replaced]), [[2, false], [1, true]]);
  });
});
