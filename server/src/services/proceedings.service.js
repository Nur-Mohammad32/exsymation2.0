import crypto from "crypto";
import { isDeepStrictEqual } from "util";

import { SECTIONS } from "../config/proceedingsLayout.js";
import ExamCommittee from "../models/examCommittee.model.js";
import Proceedings from "../models/proceedings.model.js";
import Routine from "../models/routine.model.js";
import { assertActiveTeachers, isCommitteeChairman } from "./committee.service.js";
import { httpError, objectId } from "./committeeEligibility.js";
import { listAssignments, semestersOf } from "./examAssignment.service.js";
import { renderProceedings } from "./proceedingsPdf.js";
import { notify } from "./notification.service.js";
import { shape } from "./routine.service.js";

// Reads one semester of the examination exactly as it is stored now.
async function collect(committeeId, semester) {
  const committee = await ExamCommittee.findById(committeeId)
    .populate("chairman member1 member2 tabulator1 tabulator2", "name")
    .populate("session", "session batch student_number");
  const [assignments, routines] = await Promise.all([
    listAssignments(committee),
    Routine.find({ session: committee.session._id, semester })
      .sort({ startsAt: 1 })
      .populate("course", "course_code course_name")
      .populate("invigilators", "name")
      .lean(),
  ]);
  return {
    committee,
    semester,
    assignments: assignments.filter((row) => row.semester === semester),
    routines,
  };
}

function minutesOf(exam) {
  if (!exam.startTime || !exam.endTime) return null;
  const [from, to] = [exam.startTime, exam.endTime].map((time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  });
  return to - from;
}

const DAY_WORDS = ["", "একদিন", "দুইদিন", "তিনদিন", "চারদিন", "পাঁচদিন", "ছয়দিন", "সাতদিন"];

// "একদিন 6 ঘণ্টা", or "দুইদিন 6 × 2 = 12 ঘণ্টা". Empty when a time is missing, so the
// chairman is asked for it.
function practicalTime(exams) {
  const minutes = exams.map(minutesOf);
  if (minutes.includes(null)) return "";
  const hours = (value) => String(Math.round((value / 60) * 100) / 100);
  const total = minutes.reduce((sum, value) => sum + value, 0);
  const days = new Set(exams.map((exam) => exam.day)).size;
  const dayText = DAY_WORDS[days] || `${days} দিন`;
  const even = minutes.every((value) => value === minutes[0]);
  if (exams.length === 1 || !even) return `${dayText} ${hours(total)} ঘণ্টা`;
  return `${dayText} ${hours(minutes[0])} × ${exams.length} = ${hours(total)} ঘণ্টা`;
}

function buildDocument({ committee, semester, assignments, routines }) {
  const published = routines.filter((row) => row.status !== "draft");
  const people = (list) =>
    list.filter(Boolean).map((person) => ({ teacher: String(person._id), name: person.name }));
  const snapshot = {
    batch: committee.session.batch,
    session: committee.session.session,
    semester,
    students: committee.session.student_number,
    members: people([committee.chairman, committee.member1, committee.member2]),
    external: committee.external?.name || null,
    tabulators: people([committee.tabulator1, committee.tabulator2]),
    courses: assignments.map((row) => ({
      code: row.course.course_code,
      name: row.course.course_name,
      type: row.course.course_type,
      credit: row.course.course_credit,
      teachers: people(row.firstExaminers),
    })),
    exams: published.map(shape).map((row) => ({
      kind: row.kind || "theory",
      code: row.course?.course_code || "",
      day: row.day,
      startTime: row.startTime,
      endTime: row.endTime,
      invigilators: people(row.invigilators),
    })),
  };
  const sourceHash = crypto.createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
  return { snapshot, sourceHash };
}

// Every teacher named in the document, once each, however many duties they have.
function recipientsOf(sections) {
  const ids = Object.values(sections).flatMap((rows) => rows.map((row) => row.teacher));
  return [...new Set(ids.filter(Boolean).map(String))];
}

// What the document says before the chairman types anything.
function defaultsOf(snapshot) {
  const external = snapshot.external ? [{ teacher: "", name: snapshot.external }] : [];
  const committee = [...snapshot.members, ...external];
  const viva = snapshot.courses.some((course) => course.type === "Viva-Voce");

  const practical = new Map();
  for (const exam of snapshot.exams.filter((row) => row.kind === "lab")) {
    for (const person of exam.invigilators) {
      const key = `${exam.code}|${person.teacher}`;
      if (!practical.has(key)) practical.set(key, { course: exam.code, person, exams: [] });
      practical.get(key).exams.push(exam);
    }
  }

  return {
    vivaCount: viva ? String(snapshot.students) : "",
    sections: {
      moderators: committee.map((person) => ({ ...person })),
      stencils: committee.map((person) => ({ ...person, number: "" })),
      tabulators: snapshot.tabulators.map((person) => ({ ...person })),
      practical: [...practical.values()]
        .sort((a, b) => a.course.localeCompare(b.course))
        .map(({ course, person, exams }) => ({ course, ...person, time: practicalTime(exams) })),
      viva: viva
        ? [
            ...snapshot.members.map((person) => ({ ...person, role: "শিক্ষক" })),
            ...external.map((person) => ({ ...person, role: "বহিঃস্থ সদস্য" })),
          ]
        : [],
      labCourses: snapshot.courses
        .filter((course) => course.type === "Lab")
        .flatMap((course) =>
          course.teachers.map((person) => ({
            course: course.code,
            credit: course.credit.toFixed(1),
            ...person,
            // How joint teachers divided the students is not recorded.
            students: course.teachers.length > 1 ? "" : String(snapshot.students),
          }))
        ),
      fieldReports: [],
      misc: [],
    },
  };
}

// Documents made before names were linked to accounts hold plain names. They keep what
// was typed, and people known from the committee are linked by name.
function upgrade(previous, fresh) {
  if (typeof (previous.snapshot.tabulators[0] || previous.snapshot.members[0]) !== "string") {
    return previous;
  }
  const known = new Map(
    Object.values(fresh.sections)
      .flat()
      .filter((row) => row.teacher)
      .map((row) => [row.name, row.teacher])
  );
  const link = (name) => ({ teacher: known.get(name) || "", name });
  const { snapshot } = previous;
  return {
    ...previous,
    snapshot: {
      ...snapshot,
      members: snapshot.members.map(link),
      tabulators: snapshot.tabulators.map(link),
      courses: snapshot.courses.map((course) => ({ ...course, teachers: course.first.map(link) })),
      exams: snapshot.exams.map((exam) => ({ ...exam, invigilators: exam.invigilators.map(link) })),
    },
    sections: Object.fromEntries(
      SECTIONS.map(({ key, person }) => [
        key,
        previous.sections[key].map((row) => (person ? { ...row, ...link(row.name) } : row)),
      ])
    ),
  };
}

// Fresh values, but keeping whatever the chairman typed into the earlier document.
function carryOver(fresh, earlier) {
  if (!earlier) return fresh;
  const previous = upgrade(earlier, fresh);
  const old = defaultsOf(previous.snapshot);
  const sections = {};
  for (const { key, open, person, columns } of SECTIONS) {
    const typed = previous.sections[key];
    if (open) {
      sections[key] = isDeepStrictEqual(typed, old.sections[key]) ? fresh.sections[key] : typed;
      continue;
    }
    const fixed = columns.filter((column) => column.fixed).map((column) => column.key);
    if (person) fixed.push("teacher");
    const match = (rows, row) => rows.find((item) => fixed.every((name) => item[name] === row[name]));
    sections[key] = fresh.sections[key].map((row) => {
      const was = match(typed, row);
      return was && !isDeepStrictEqual(was, match(old.sections[key], row)) ? was : row;
    });
  }
  const vivaCount = previous.vivaCount === old.vivaCount ? fresh.vivaCount : previous.vivaCount;
  return { sections, vivaCount };
}

// What still has to happen in the examination itself.
function examProblems({ committee, assignments, routines }) {
  const problems = [];
  const graded = assignments.filter((row) => row.course.course_type !== "Viva-Voce");
  if (graded.length === 0) problems.push("No courses are listed for this semester");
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
  for (const { key, label, columns } of SECTIONS) {
    for (const column of columns.filter((item) => !item.optional)) {
      const empty = doc.sections[key].filter((row) => !row[column.key]).length;
      if (empty > 0) problems.push(`${label}: fill in ${column.title} (${empty} empty)`);
    }
  }
  if (doc.sections.viva.length > 0 && !doc.vivaCount) problems.push("Viva: enter the number of examinees");
  return problems;
}

async function problemsOf(doc) {
  const source = await collect(doc.committee, doc.semester);
  const problems = [...examProblems(source), ...documentProblems(doc)];
  if (buildDocument(source).sourceHash !== doc.sourceHash) {
    problems.unshift("The committee's assignments or routines have changed. Generate the document again.");
  }
  return problems;
}

// Creates the semester's document, or refreshes the open one from the current assignments.
async function generate(committee, semester) {
  if (!semestersOf(committee).includes(semester)) {
    throw httpError("This semester does not belong to the committee");
  }
  const key = { committee: committee._id, semester };
  const [source, open, last] = await Promise.all([
    collect(committee._id, semester),
    Proceedings.findOne({ ...key, open: true }).lean(),
    Proceedings.findOne(key).sort({ version: -1 }).lean(),
  ]);
  const built = buildDocument(source);
  const content = carryOver(defaultsOf(built.snapshot), open || last);
  const values = {
    ...built,
    ...content,
    recipients: recipientsOf(content.sections),
    status: "draft",
    verifiedAt: null,
  };

  if (open) {
    const updated = await Proceedings.findOneAndUpdate(
      { _id: open._id, open: true, revision: open.revision },
      { $set: values, $inc: { revision: 1 } },
      { returnDocument: "after", runValidators: true }
    );
    if (updated) return updated;
    throw httpError("The document was just changed. Reload the page.", 409);
  }
  // Start from the names used last time, so they are typed only once.
  const recent =
    last ||
    (await Proceedings.findOne({ university: { $ne: "" }, department: { $ne: "" } })
      .sort({ updatedAt: -1 })
      .select("university department")
      .lean());
  try {
    return await Proceedings.create({
      ...values,
      ...key,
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
  if (doc.status === "published") throw httpError("A document that was sent cannot be changed", 409);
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

// Takes the typed cells only. Fixed cells and fixed row counts stay as stored.
function applyEdit(stored, input) {
  const sections = {};
  for (const { key, label, open, person, columns } of SECTIONS) {
    const rows = input[key];
    if (!open && rows.length !== stored[key].length) {
      throw httpError(`${label}: rows cannot be added or removed here`);
    }
    const next = rows.map((row, i) => ({
      // The account behind the name. Empty for people without one, such as external members.
      ...(person && { teacher: open ? row.teacher : stored[key][i].teacher }),
      ...Object.fromEntries(
        columns.map((column) => [column.key, column.fixed ? stored[key][i][column.key] : row[column.key]])
      ),
    }));
    // Rows left completely empty are dropped.
    sections[key] = open ? next.filter((row) => Object.values(row).some(Boolean)) : next;
  }
  return sections;
}

// Any edit sends a verified document back to draft.
async function edit(committeeId, id, input) {
  const doc = await findOpen(committeeId, id, input.revision);
  // A document from before this check has to be generated again first.
  if (doc.sections.tabulators.some((row) => row.teacher === undefined)) {
    throw httpError("Generate this document again before editing it", 409);
  }
  const { university, department, vivaCount } = input;
  const sections = applyEdit(doc.sections, input.sections);
  const recipients = recipientsOf(sections);
  const added = recipients.filter((id) => !doc.recipients.some((known) => String(known) === id));
  await assertActiveTeachers(added);
  return transition(doc, doc.status, {
    sections,
    recipients,
    university,
    department,
    vivaCount,
    status: "draft",
    verifiedAt: null,
  });
}

const wasSentTo = (doc, teacherId) =>
  doc.status === "published" && doc.recipients.some((id) => String(id) === String(teacherId));

async function assertReady(doc) {
  const problems = await problemsOf(doc);
  if (problems.length > 0) throw httpError(problems.join(". "), 409);
}

async function verify(committeeId, id, revision) {
  const doc = await findOpen(committeeId, id, revision);
  if (doc.status !== "draft") throw httpError("This document is already finalized", 409);
  await assertReady(doc);
  return transition(doc, "draft", { status: "verified", verifiedAt: new Date() });
}

async function publish(committeeId, id, revision, actorId) {
  const doc = await findOpen(committeeId, id, revision);
  if (doc.status !== "verified") throw httpError("Finalize the document before sending it", 409);
  await assertReady(doc);

  const publishedAt = new Date();
  doc.status = "published";
  doc.publishedAt = publishedAt;
  const pdf = await renderProceedings(doc);
  const updated = await transition(doc, "verified", { status: "published", open: false, publishedAt, pdf });

  await notify({
    from: actorId,
    to: updated.recipients,
    title: "কার্যবিবরণী",
    body: `The কার্যবিবরণী for batch ${updated.snapshot.batch}, Semester ${updated.semester} names you. Open it to view or download the PDF.`,
    link: `/documents?open=${updated._id}`,
  });
  return updated;
}

// Only the committee chairman who prepares it, and once it is sent, the teachers it names.
async function getPdf(id, teacherId) {
  const doc = await Proceedings.findById(objectId(id, "Invalid id")).select("+pdf");
  if (!doc) throw httpError("Document not found", 404);
  const committee = await ExamCommittee.findById(doc.committee).lean();
  const allowed = isCommitteeChairman(committee, teacherId) || wasSentTo(doc, teacherId);
  if (!allowed) throw httpError("Forbidden", 403);
  return { doc, pdf: doc.pdf || (await renderProceedings(doc)) };
}

// Ids of sent documents that a newer sent version has replaced.
async function replacedIds(docs) {
  if (docs.length === 0) return new Set();
  const sent = await Proceedings.find({
    committee: { $in: docs.map((doc) => doc.committee) },
    status: "published",
  })
    .select("committee semester version")
    .lean();
  const newer = (doc) =>
    sent.some(
      (row) =>
        String(row.committee) === String(doc.committee) &&
        row.semester === doc.semester &&
        row.version > doc.version
    );
  return new Set(docs.filter(newer).map((doc) => String(doc._id)));
}

export { replacedIds, wasSentTo, problemsOf, generate, edit, verify, publish, getPdf };
