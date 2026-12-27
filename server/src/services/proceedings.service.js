import crypto from "crypto";

import { DUTIES } from "../config/duties.js";
import ExamCommittee from "../models/examCommittee.model.js";
import PaymentRate from "../models/paymentRate.model.js";
import Proceedings from "../models/proceedings.model.js";
import Routine from "../models/routine.model.js";
import { isCommitteeChairman, isCommitteeMember, isDepartmentChairman } from "./committee.service.js";
import { httpError, objectId } from "./committeeEligibility.js";
import { listAssignments } from "./examAssignment.service.js";
import { renderProceedings } from "./proceedingsPdf.js";
import { notify } from "./notification.service.js";
import { scope, shape } from "./routine.service.js";

async function getRates() {
  const saved = new Map((await PaymentRate.find().lean()).map((row) => [row.duty, row]));
  return Object.entries(DUTIES).map(([duty, { label, units }]) => {
    const row = saved.get(duty);
    return { duty, label, units, unit: row?.unit || units[0], rate: row?.rate ?? null };
  });
}

async function saveRates(rates) {
  await PaymentRate.bulkWrite(
    rates.map(({ duty, unit, rate }) => ({
      updateOne: { filter: { duty }, update: { $set: { unit, rate } }, upsert: true },
    }))
  );
  return getRates();
}

// Reads the examination exactly as it is stored now.
async function collect(committeeId) {
  const committee = await ExamCommittee.findById(committeeId)
    .populate("chairman member1 member2 tabulator1 tabulator2", "name")
    .populate("session", "session batch student_number");
  const [assignments, routines] = await Promise.all([
    listAssignments(committee),
    Routine.find(scope({ session: committee.session._id, semester: committee.semester }))
      .sort({ startsAt: 1 })
      .populate("course", "course_code course_name")
      .populate("invigilators", "name")
      .lean(),
  ]);
  return { committee, assignments, routines };
}

function buildDocument({ committee, assignments, routines }) {
  const students = committee.session.student_number;
  const published = routines.filter((row) => row.status !== "draft");
  const person = (doc) => (doc ? { teacher: String(doc._id), name: doc.name } : null);

  const snapshot = {
    batch: committee.session.batch,
    session: committee.session.session,
    semester: committee.semester,
    students,
    chairman: committee.chairman?.name,
    internalMembers: [committee.member1?.name, committee.member2?.name].filter(Boolean),
    external: committee.external
      ? { name: committee.external.name, institution: committee.external.institution || "" }
      : null,
    tabulators: [committee.tabulator1?.name, committee.tabulator2?.name].filter(Boolean),
    courses: assignments.map((row) => ({
      semester: row.semester,
      code: row.course.course_code,
      name: row.course.course_name,
      type: row.course.course_type,
      first: row.firstExaminers.map((teacher) => teacher.name),
      second: row.secondExaminer?.name || null,
      third: row.thirdExaminer?.teacher.name || null,
      thirdCount: row.thirdExaminer?.studentCount ?? null,
    })),
    exams: published.map(shape).map((row) => ({
      kind: row.kind || "theory",
      code: row.course?.course_code || "",
      name: row.course?.course_name || "",
      day: row.day,
      startTime: row.startTime,
      endTime: row.endTime,
      invigilators: row.invigilators.map((teacher) => teacher.name),
    })),
  };

  // `counts` holds the quantity for each unit the duty can be paid by.
  const duties = [];
  const add = (duty, who, detail, counts) => {
    if (who) duties.push({ duty, ...who, detail, counts });
  };
  const flat = { person: 1, student: students };
  add("committeeChairman", person(committee.chairman), "", flat);
  add("internalMember", person(committee.member1), "", flat);
  add("internalMember", person(committee.member2), "", flat);
  if (committee.external) {
    const { name, institution } = committee.external;
    add("externalMember", { teacher: null, name }, institution || "", flat);
  }
  for (const row of assignments) {
    const code = row.course.course_code;
    // Who marked how many scripts is unknown when a course is taught jointly.
    const joint = row.firstExaminers.length > 1;
    for (const teacher of row.firstExaminers) {
      add("firstExaminer", person(teacher), code, { course: 1, student: joint ? null : students });
    }
    add("secondExaminer", person(row.secondExaminer), code, { course: 1, student: students });
    add("thirdExaminer", person(row.thirdExaminer?.teacher), code, {
      course: 1,
      student: row.thirdExaminer?.studentCount ?? null,
    });
  }
  add("tabulator", person(committee.tabulator1), "", flat);
  add("tabulator", person(committee.tabulator2), "", flat);
  for (const kind of ["theory", "lab"]) {
    const byTeacher = new Map();
    for (const exam of published.filter((row) => (row.kind || "theory") === kind)) {
      for (const teacher of exam.invigilators) {
        const id = String(teacher._id);
        if (!byTeacher.has(id)) byTeacher.set(id, { teacher, codes: [] });
        byTeacher.get(id).codes.push(exam.course?.course_code || "");
      }
    }
    for (const { teacher, codes } of byTeacher.values()) {
      add(`${kind}Invigilator`, person(teacher), codes.join(", "), { exam: codes.length });
    }
  }

  const sourceHash = crypto
    .createHash("sha256")
    .update(JSON.stringify({ snapshot, duties }))
    .digest("hex");
  const recipients = [...new Set(duties.map((row) => row.teacher).filter(Boolean))];
  return { snapshot, duties, sourceHash, recipients };
}

// What still has to happen in the examination itself.
function examProblems({ committee, assignments, routines }) {
  const problems = [];
  const graded = assignments.filter((row) => row.course.course_type !== "Viva-Voce");
  if (graded.length === 0) problems.push("No courses are listed for these semesters");
  for (const row of graded.filter((item) => !item.complete)) {
    problems.push(`${row.course.course_code} needs a first and second examiner`);
  }
  if (!committee.tabulator1 || !committee.tabulator2) problems.push("Two tabulators are not assigned");
  if (!committee.external) problems.push("The committee has no external member");
  const drafts = routines.filter((row) => row.status === "draft").length;
  if (drafts > 0) problems.push(`${drafts} scheduled ${drafts === 1 ? "exam is" : "exams are"} not published`);
  const now = new Date();
  const ahead = routines.filter((row) => row.status !== "draft" && (row.endsAt || row.date) > now).length;
  if (ahead > 0) problems.push(`${ahead} ${ahead === 1 ? "exam has" : "exams have"} not finished yet`);
  const scheduled = new Set(routines.map((row) => String(row.course?._id)));
  for (const row of graded.filter((item) => !scheduled.has(String(item.course._id)))) {
    problems.push(`${row.course.course_code} has no exam in the routine`);
  }
  return problems;
}

function documentProblems(doc) {
  const problems = [];
  if (!doc.university) problems.push("Enter the university name");
  if (!doc.department) problems.push("Enter the department name");
  const missing = (field) => doc.lines.filter((line) => line[field] === null || line[field] === undefined);
  const labels = [...new Set(missing("rate").map((line) => DUTIES[line.duty].label))];
  if (labels.length > 0) problems.push(`Enter a rate for: ${labels.join(", ")}`);
  for (const line of missing("quantity")) {
    problems.push(`Enter the quantity for ${line.name}, ${DUTIES[line.duty].label} ${line.detail}`.trim());
  }
  return problems;
}

async function problemsOf(doc) {
  const source = await collect(doc.committee);
  const problems = [...examProblems(source), ...documentProblems(doc)];
  if (buildDocument(source).sourceHash !== doc.sourceHash) {
    problems.unshift("The committee's assignments or routines have changed. Generate the document again.");
  }
  return problems;
}

// Creates the document, or refreshes the open one from the current assignments.
async function generate(committeeId) {
  const [source, rates, open, last] = await Promise.all([
    collect(committeeId),
    getRates(),
    Proceedings.findOne({ committee: committeeId, open: true }),
    Proceedings.findOne({ committee: committeeId }).sort({ version: -1 }).select("version").lean(),
  ]);
  const { snapshot, duties, sourceHash, recipients } = buildDocument(source);
  const rateOf = new Map(rates.map((row) => [row.duty, row]));
  const lines = duties.map(({ counts, ...line }) => {
    const { unit, rate } = rateOf.get(line.duty);
    return { ...line, unit, rate, quantity: counts[unit] ?? null };
  });
  const values = { snapshot, sourceHash, lines, recipients, status: "draft", verifiedAt: null };

  if (open) {
    const updated = await Proceedings.findOneAndUpdate(
      { _id: open._id, open: true },
      { $set: values, $inc: { revision: 1 } },
      { returnDocument: "after", runValidators: true }
    );
    if (updated) return updated;
    throw httpError("The document was just published. Reload the page.", 409);
  }
  // Start from the names used last time, so they are typed only once.
  const recent = await Proceedings.findOne({ university: { $ne: "" }, department: { $ne: "" } })
    .sort({ updatedAt: -1 })
    .select("university department")
    .lean();
  try {
    return await Proceedings.create({
      ...values,
      committee: committeeId,
      version: (last?.version || 0) + 1,
      university: recent?.university || "",
      department: recent?.department || "",
    });
  } catch (err) {
    if (err.code === 11000) throw httpError("The document was just generated. Reload the page.", 409);
    throw err;
  }
}

const STALE = "Someone changed this document since you opened it. Reload the page and check it again.";

async function findOpen(committeeId, id, revision) {
  const doc = await Proceedings.findOne({ _id: objectId(id, "Invalid id"), committee: committeeId });
  if (!doc) throw httpError("Document not found", 404);
  if (doc.status === "published") throw httpError("A published document cannot be changed", 409);
  if (doc.revision !== revision) throw httpError(STALE, 409);
  return doc;
}

// Applies only if the document is still the one that was checked.
async function transition(doc, status, set) {
  const updated = await Proceedings.findOneAndUpdate(
    { _id: doc._id, status, revision: doc.revision },
    { $set: set, $inc: { revision: 1 } },
    { returnDocument: "after", runValidators: true }
  );
  if (!updated) throw httpError(STALE, 409);
  return updated;
}

// Any edit sends a verified document back to draft.
async function edit(committeeId, id, input) {
  const doc = await findOpen(committeeId, id, input.revision);
  const changes = new Map(input.lines.map((line) => [line._id, line]));
  const lines = doc.lines.map((line) => {
    const change = changes.get(String(line._id));
    changes.delete(String(line._id));
    return change
      ? { ...line.toObject(), quantity: change.quantity, rate: change.rate }
      : line.toObject();
  });
  if (changes.size > 0) throw httpError("Unknown payment line");
  const { university, department, remarks } = input;
  return transition(doc, doc.status, {
    lines,
    university,
    department,
    remarks,
    status: "draft",
    verifiedAt: null,
  });
}

async function assertReady(doc) {
  const problems = await problemsOf(doc);
  if (problems.length > 0) throw httpError(problems.join(". "), 409);
}

async function verify(committeeId, id, revision) {
  const doc = await findOpen(committeeId, id, revision);
  if (doc.status !== "draft") throw httpError("This document is already verified", 409);
  await assertReady(doc);
  return transition(doc, "draft", { status: "verified", verifiedAt: new Date() });
}

async function publish(committeeId, id, revision, actorId) {
  const doc = await findOpen(committeeId, id, revision);
  if (doc.status !== "verified") throw httpError("Verify the document before publishing it", 409);
  await assertReady(doc);

  const publishedAt = new Date();
  doc.status = "published";
  doc.publishedAt = publishedAt;
  const pdf = await renderProceedings(doc);
  const updated = await transition(doc, "verified", { status: "published", open: false, publishedAt, pdf });

  await notify({
    from: actorId,
    to: updated.recipients,
    title: "কার্যবিবরণী published",
    body: `The কার্যবিবরণী for batch ${updated.snapshot.batch}, Semesters ${updated.snapshot.semester} & ${updated.snapshot.semester + 1} is ready to view and download.`,
    link: "/documents",
  });
  return updated;
}

// Published: its recipients and anyone who can see the committee.
// Not published: only the committee's own chairman.
async function getPdf(id, teacherId) {
  const doc = await Proceedings.findById(objectId(id, "Invalid id")).select("+pdf");
  if (!doc) throw httpError("Document not found", 404);
  const committee = await ExamCommittee.findById(doc.committee).lean();
  const allowed =
    doc.status === "published"
      ? doc.recipients.some((recipient) => String(recipient) === String(teacherId)) ||
        isCommitteeMember(committee, teacherId) ||
        (await isDepartmentChairman(teacherId))
      : isCommitteeChairman(committee, teacherId);
  if (!allowed) throw httpError("Forbidden", 403);
  return { doc, pdf: doc.pdf || (await renderProceedings(doc)) };
}

export { getRates, saveRates, problemsOf, generate, edit, verify, publish, getPdf };
