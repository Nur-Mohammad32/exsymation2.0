// The university's "পরীক্ষা সংক্রান্ত কাজের পারিতোষিক বিল ফরম – ১". Everything that decides what a bill contains is
// in this file. A saved bill keeps its own copy of the lines and the version below. Bills made with another version
// are not shown; the teacher generates them again.
export const BILL_VERSION = "form-1";

// The printed rows, in order. `merge` joins two neighbouring cells, as on the paper form. Rows without data in the
// system (translation, thesis, supervision, incidental costs) stay blank, to be filled in by hand.
export const BILL_ROWS = [
  { key: "questions", title: "প্রশ্নপত্র প্রণয়ন" },
  { key: "translation", title: "অনুবাদ" },
  { key: "moderators", title: "প্রশ্নপত্র পরিমার্জনা" },
  { key: "scripts", title: "উত্তরপত্র মূল্যায়ন" },
  { key: "practical", title: "ব্যবহারিক পরীক্ষা", merge: ["members", "hours"] },
  { key: "viva", title: "মৌখিক পরীক্ষা" },
  { key: "thesis", title: "থিসিস/প্রজেক্ট/ইন্টার্নশীপ/ডিফেন্স/রিপোর্ট মূল্যায়ন", merge: ["course", "copies"] },
  { key: "labCourses", title: "অনুশীলনী", merge: ["copies", "members"] },
  { key: "tabulators", title: "টেবুলেশন" },
  { key: "stencils", title: "স্টেনসিল কাটা" },
  { key: "chairman", title: "কমিটির সভাপতির পারিতোষিক" },
  { key: "supervisor", title: "তত্ত্বাবধায়কের সম্মানী\nস্নাতকোত্তর/এম.ফিল/পিএইচ.ডি" },
];
const TITLES = Object.fromEntries(BILL_ROWS.map(({ key, title }) => [key, title]));

const latin = (value) => String(value).replace(/[০-৯]/g, (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit));
const count = (value) => Number(latin(value || "")) || null;
const people = (value) => (value ? `${value} জন` : "");
const copies = (value) => (value ? `${value} টি` : "");
// "CSE-205" -> "CSE"
const departmentOf = (code) => /^[A-Za-z]+/.exec(code || "")?.[0].toUpperCase() || "";

function hoursOf(doc, code) {
  const exam = doc.snapshot.exams.find((row) => row.kind === "theory" && row.code === code);
  if (!exam?.startTime || !exam.endTime) return "";
  const minutes = (time) => time.split(":").reduce((hours, part) => hours * 60 + Number(part), 0);
  return `${Math.round(((minutes(exam.endTime) - minutes(exam.startTime)) / 60) * 100) / 100} ঘণ্টা`;
}

// Everything one teacher did in this examination. duty: whose rate, set by the admin, is used.
// students and exams: how many to count when that rate is per student or per exam.
export function dutiesOf(doc, assignments, teacherId) {
  const { snapshot, sections } = doc;
  const { students } = snapshot;
  const mine = (value) => String(value?._id || value || "") === teacherId;
  const rows = (key) => sections[key].filter((row) => row.teacher === teacherId);
  const lines = [];
  const add = (key, duty, { course = "", detail = "", ...cells } = {}, counted = {}) =>
    lines.push({
      row: key,
      label: TITLES[key],
      detail: [course, detail].filter(Boolean).join(", "),
      cells: { department: departmentOf(course), course, ...cells },
      duty,
      students,
      exams: 1,
      ...counted,
    });

  // Written papers come from the examiner assignments. The course teacher, who is the first examiner, sets the paper.
  const written = assignments.filter((row) => row.course?.course_type === "Theory");
  for (const row of written.filter((item) => item.firstExaminers.some(mine))) {
    const course = row.course.course_code;
    add("questions", "questionSetter", { course, hours: hoursOf(doc, course) });
  }
  for (const row of written) {
    const course = row.course.course_code;
    const third = mine(row.thirdExaminer?.teacher);
    const duty =
      (row.firstExaminers.some(mine) && "firstExaminer") ||
      (mine(row.secondExaminer) && "secondExaminer") ||
      (third && "thirdExaminer");
    if (!duty) continue;
    const scripts = third ? row.thirdExaminer.studentCount : students;
    add("scripts", duty, { course, copies: copies(scripts), detail: copies(scripts) }, { students: scripts });
  }

  // The rest is what the কার্যবিবরণী says.
  rows("moderators").forEach(() => add("moderators", "questionModerator"));
  for (const { course, time } of rows("practical")) {
    const exams = snapshot.exams.filter(
      (exam) =>
        exam.kind === "lab" && exam.code === course && exam.invigilators.some((person) => person.teacher === teacherId),
    ).length;
    add("practical", "labInvigilator", { course, members: time, detail: time }, { exams });
  }
  const viva = snapshot.courses.find((course) => course.type === "Viva-Voce")?.code;
  rows("viva").forEach(() => {
    const examinees = count(doc.vivaCount);
    add("viva", "vivaExaminer", { course: viva, members: people(examinees) }, { students: examinees });
  });
  for (const row of rows("labCourses")) {
    const pupils = count(row.students);
    add("labCourses", "labCourseTeacher", { course: row.course, copies: people(pupils) }, { students: pupils });
  }
  rows("tabulators").forEach(() => add("tabulators", "tabulator", { members: people(students) }));
  rows("stencils").forEach(({ number }) => add("stencils", "stencilTyping", { copies: number, detail: number }));
  if (snapshot.members[0]?.teacher === teacherId) add("chairman", "committeeChairman");

  const order = BILL_ROWS.map(({ key }) => key);
  return lines.sort((a, b) => order.indexOf(a.row) - order.indexOf(b.row));
}

export function quantityOf(unit, line) {
  if (unit === "student") return line.students;
  return unit === "exam" ? line.exams : 1;
}
