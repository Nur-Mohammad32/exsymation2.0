import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "t".repeat(64);
process.env.JWT_ADMIN_SECRET = "a".repeat(64);
process.env.ENCRYPTION_KEY = "b".repeat(64);
process.env.APP_TIMEZONE = "Asia/Dhaka";

const { default: app } = await import("../src/app.js");
const { default: Teacher } = await import("../src/models/teacher.model.js");
const { default: Session } = await import("../src/models/session.model.js");
const { default: DepartmentChairman } = await import("../src/models/departmentChairman.model.js");
const { default: Admin } = await import("../src/models/admin.model.js");
const { signAdminAccess, signTeacherAccess } = await import("../src/utils/jwt.js");

let mongo;
let counter = 0;

export async function startDb() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongo.stop();
}

export async function clearDb() {
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
}

export function makeTeacher(name, extra = {}) {
  counter += 1;
  return Teacher.create({
    name,
    email: `teacher${counter}@example.com`,
    passwordHash: "not-used",
    mustChangePassword: false,
    ...extra,
  });
}

export function makeBatch(batch, extra = {}) {
  return Session.create({ session: `S-${batch}`, batch, student_number: 40, ...extra });
}

export function makeDepartmentChairman(teacher) {
  return DepartmentChairman.create({ teacher: teacher._id });
}

// Calls the real app as a teacher. A fresh IP per call keeps the rate limiter quiet.
export function as(teacher) {
  return callWith(signTeacherAccess(teacher._id, ["teacher"]));
}

export async function asAdmin() {
  counter += 1;
  const admin = await Admin.create({ username: `admin${counter}`, passwordHash: "not-used" });
  return callWith(signAdminAccess(admin._id));
}

// The admin records who teaches a course, which makes them its First Examiner.
export async function setCourseTeachers(batch, semester, course, teachers) {
  const admin = await asAdmin();
  return admin.put(`/api/admin/course-teachers/${course._id}`, {
    batch: String(batch._id),
    semester,
    teachers: teachers.map((teacher) => String(teacher._id)),
  });
}

function callWith(token) {
  const call = (method) => (url, body) => {
    counter += 1;
    const agent = request(app);
    const req = agent[method](url)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Forwarded-For", `10.${(counter >> 16) & 255}.${(counter >> 8) & 255}.${counter & 255}`);
    return body === undefined ? req : req.send(body);
  };
  return { get: call("get"), post: call("post"), patch: call("patch"), put: call("put"), del: call("delete") };
}

export const EXTERNAL = { name: "Dr. External", institution: "Other University" };

export function committeeBody(batch, [chairman, member1, member2], extra = {}) {
  return {
    chairman: String(chairman._id),
    member1: String(member1._id),
    member2: String(member2._id),
    external: EXTERNAL,
    session: String(batch._id),
    semester: 1,
    start: "2026-12-01T00:00:00.000Z",
    end: "2027-06-01T00:00:00.000Z",
    ...extra,
  };
}
