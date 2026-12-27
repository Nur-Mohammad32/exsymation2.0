import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  as,
  clearDb,
  committeeBody,
  makeBatch,
  makeDepartmentChairman,
  makeTeacher,
  startDb,
  stopDb,
} from "./helpers.js";

const { default: TeacherCommitteeClaim } = await import("../src/models/teacherCommitteeClaim.model.js");
const { default: Routine } = await import("../src/models/routine.model.js");
const { default: Course } = await import("../src/models/course.model.js");

let head, a, b, c, d, e, f, b32, b34;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  [head, a, b, c, d, e, f] = await Promise.all(["Head", "A", "B", "C", "D", "E", "F"].map((n) => makeTeacher(n)));
  [b32, b34] = await Promise.all([makeBatch("32"), makeBatch("34")]);
  await makeDepartmentChairman(head);
});

async function create(batch, people, extra) {
  const res = await as(head).post("/api/committees", committeeBody(batch, people, extra));
  assert.equal(res.status, 201, res.text);
  return res.body.data;
}

describe("creating a committee", () => {
  it("needs exactly four members, including the external", async () => {
    const body = committeeBody(b32, [a, b, c]);
    for (const url of ["/api/committees", "/api/chairman/committees"]) {
      for (const field of ["member2", "external", "chairman"]) {
        assert.equal((await as(head).post(url, { ...body, [field]: undefined })).status, 400);
      }
      assert.equal((await as(head).post(url, { ...body, member1: body.chairman })).status, 400);
    }
    const res = await as(head).post("/api/chairman/committees", body);
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.data.external.name, "Dr. External");
    assert.equal(res.body.data.chairman.name, "A");
  });

  it("is for the department chairman only", async () => {
    const committee = await create(b32, [a, b, c]);
    for (const user of [a, b, e]) {
      assert.equal((await as(user).post("/api/committees", committeeBody(b34, [d, b, c]))).status, 403);
      assert.equal((await as(user).post("/api/chairman/committees", committeeBody(b34, [d, b, c]))).status, 403);
      assert.equal((await as(user).patch(`/api/committees/${committee._id}`, { member1: String(d._id) })).status, 403);
    }
  });

  it("allows a teacher on only one active committee, in any position and endpoint", async () => {
    const first = await create(b32, [a, b, c]);
    for (const url of ["/api/committees", "/api/chairman/committees"]) {
      for (const people of [[d, b, e], [d, e, a], [b, d, e]]) {
        const res = await as(head).post(url, committeeBody(b34, people));
        assert.equal(res.status, 409);
        assert.match(res.body.error, /already on an active exam committee/);
      }
    }
    const second = await create(b34, [d, e, f]);
    const url = `/api/committees/${second._id}`;
    assert.equal((await as(head).patch(url, { member1: String(c._id) })).status, 409);
    // Closing a committee frees all of its members, and so does leaving it.
    await as(a).patch(`/api/committees/${first._id}/status`, { status: "completed" });
    assert.equal((await as(head).patch(url, { member1: String(c._id) })).status, 200);
    assert.equal((await as(head).patch(`/api/committees/${first._id}/status`, { status: "active" })).status, 409);
    await create(await makeBatch("36"), [a, b, e]);
  });

  it("lets members of the same committee swap places", async () => {
    const { _id } = await create(b32, [a, b, c]);
    const res = await as(head).patch(`/api/committees/${_id}`, { chairman: String(b._id), member1: String(a._id) });
    assert.equal(res.status, 200, res.text);
    const query = `session=${b34._id}&committee=${_id}`;
    const names = async (url) => (await as(head).get(url)).body.eligible.map((t) => t.name);
    assert.ok((await names(`/api/committees/eligible-chairmen?${query}`)).includes("C"));
    assert.ok(!(await names(`/api/committees/eligible-chairmen?session=${b34._id}`)).includes("C"));
    assert.ok((await names(`/api/chairman/committees/eligible-teachers?${query}`)).includes("C"));
    assert.ok(!(await names("/api/chairman/committees/eligible-teachers")).includes("C"));
  });

  it("gives back every reservation when creation fails", async () => {
    await create(b32, [a, b, c]);
    // E and F are free, but the batch and term are taken.
    assert.equal((await as(head).post("/api/committees", committeeBody(b32, [d, e, f]))).status, 409);
    await create(b34, [d, e, f]);
  });
});

describe("chairman rules", () => {
  it("allows only one active chairmanship, in every endpoint", async () => {
    const first = await create(b32, [a, b, c]);
    assert.equal((await as(head).post("/api/committees", committeeBody(b34, [a, e, f]))).status, 409);
    assert.equal((await as(head).post("/api/chairman/committees", committeeBody(b34, [a, e, f]))).status, 409);
    const second = await create(b34, [d, e, f]);
    assert.equal((await as(head).patch(`/api/committees/${second._id}`, { chairman: String(a._id) })).status, 409);

    assert.equal((await as(head).patch(`/api/committees/${first._id}/status`, { status: "completed" })).status, 200);
    assert.equal((await as(head).patch(`/api/committees/${second._id}`, { chairman: String(a._id) })).status, 200);
    // Reopening the first would give A two chairmanships.
    assert.equal((await as(head).patch(`/api/committees/${first._id}/status`, { status: "active" })).status, 409);
  });

  it("never lets a teacher chair the same batch twice", async () => {
    const first = await create(b32, [a, b, c]);
    await as(head).del(`/api/committees/${first._id}`);
    const again = await as(head).post("/api/committees", committeeBody(b32, [a, b, c], { semester: 3 }));
    assert.equal(again.status, 409);
    await create(b34, [a, b, c]);
  });

  it("remembers a chairman who was replaced", async () => {
    const first = await create(b32, [a, b, c]);
    const url = `/api/committees/${first._id}`;
    assert.equal((await as(head).patch(url, { chairman: String(d._id) })).status, 200);
    assert.equal((await as(head).patch(url, { chairman: String(a._id) })).status, 409);
    assert.equal((await as(head).post("/api/committees", committeeBody(b32, [a, b, c], { semester: 3 }))).status, 409);

    const { body } = await as(head).get(`/api/committees/eligible-chairmen?session=${b32._id}`);
    const blocked = body.unavailable.map((t) => t.name).sort();
    assert.deepEqual(blocked, ["A", "B", "C", "D"]);
    // A was released, so another batch is fine.
    await create(b34, [a, e, f]);
  });

  it("lets only one of many simultaneous requests win", async () => {
    const batches = await Promise.all(["40", "41", "42", "43", "44"].map((n) => makeBatch(n)));
    const results = await Promise.all(
      batches.map((batch) => as(head).post("/api/committees", committeeBody(batch, [a, b, c])))
    );
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 4);
  });

  it("ignores a claim left by a committee the teacher is not on", async () => {
    const old = await create(b32, [a, b, c]);
    await TeacherCommitteeClaim.create({
      teacher: d._id, committee: old._id, session: b32._id, semester: 1, start: new Date(), end: new Date(),
    });
    await create(b34, [d, e, f]);
  });
});

describe("closing a committee", () => {
  it("lets its chairman move forward only", async () => {
    const { _id } = await create(b32, [a, b, c]);
    const url = `/api/committees/${_id}/status`;
    for (const user of [b, c, e]) assert.equal((await as(user).patch(url, { status: "completed" })).status, 403);
    assert.equal((await as(a).patch(url, { status: "completed" })).status, 200);
    assert.equal((await as(a).patch(url, { status: "active" })).status, 409);
    assert.equal((await as(a).patch(url, { status: "inactive" })).status, 200);
    assert.equal((await as(head).patch(url, { status: "active" })).status, 200);
  });

  it("keeps history readable for members and nobody else", async () => {
    const { _id } = await create(b32, [a, b, c]);
    await as(head).del(`/api/committees/${_id}`);
    for (const user of [a, b, c, head]) {
      assert.equal((await as(user).get(`/api/committees/${_id}`)).status, 200);
      assert.equal((await as(user).get("/api/committees")).body.data.length, 1);
    }
    assert.equal((await as(e).get(`/api/committees/${_id}`)).status, 403);
    assert.equal((await as(e).get("/api/committees")).body.data.length, 0);
  });

  it("cannot be edited or reused for another batch once closed", async () => {
    const { _id } = await create(b32, [a, b, c]);
    const url = `/api/committees/${_id}`;
    await as(head).patch(`${url}/status`, { status: "completed" });
    assert.equal((await as(head).patch(url, { member1: String(d._id) })).status, 409);
    assert.equal((await as(head).patch(url, { session: String(b34._id), status: "active" })).status, 409);
  });

  it("keeps its batch once exam data exists", async () => {
    const { _id } = await create(b32, [a, b, c]);
    const course = await Course.create({ course_code: "CSE1", course_name: "X", course_type: "Theory", course_credit: 3 });
    await Routine.create({ session: b32._id, semester: 2, date: new Date(), time: "10:00", course: course._id });
    assert.equal((await as(head).patch(`/api/committees/${_id}`, { session: String(b34._id) })).status, 409);
    assert.equal((await as(head).patch(`/api/committees/${_id}`, { member1: String(d._id) })).status, 200);
  });
});

describe("roles", () => {
  it("adds roles to a teacher and drops them on closing", async () => {
    const roles = async (t) => (await as(t).get("/api/me")).body.roles;
    const { _id } = await create(b32, [a, b, c]);
    assert.deepEqual(await roles(e), ["teacher"]);
    assert.deepEqual(await roles(head), ["teacher", "chairman"]);
    assert.ok((await roles(a)).includes("teacher") && (await roles(a)).includes("committee-chairman"));
    assert.ok(!(await roles(b)).includes("committee-chairman"));
    const mine = (await as(b).get("/api/committees")).body.data[0].permissions;
    assert.deepEqual(mine, { isCommitteeChairman: false, canManageExam: false, canManageCommittee: false });
    await as(a).patch(`/api/committees/${_id}/status`, { status: "completed" });
    assert.ok(!(await roles(a)).includes("committee-chairman"));
  });
});
