import { bangla, termTitle } from "../config/proceedingsLayout.js";
import { wallClock } from "../utils/timezone.js";
import { MARGIN, NAVY, openPdf } from "./pdfPage.js";

const KINDS = { theory: "তত্ত্বীয়", lab: "ব্যবহারিক" };
const COPIES = { invigilator: "পরিদর্শক কপি", student: "শিক্ষার্থী কপি" };
const DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

const dateOf = (day) => bangla(day.split("-").reverse().join("-"));
const timeOf = ({ startTime, endTime }) => bangla([startTime, endTime].filter(Boolean).join(" - "));
const invigilatorsOf = ({ invigilators }) => invigilators.map((teacher) => teacher.name).join(", ");

// The student copy never carries the invigilators' names.
function renderRoutine({ copy, kind, semester, batch, session, heading, exams, updatedAt }) {
  const named = copy === "invigilator";
  const { pdf, width, rule, table, finish } = openPdf(`Exam routine - Batch ${batch}, Semester ${semester}`);
  const center = { width, align: "center" };

  pdf.fillColor(NAVY).font("bold").fontSize(17).text(`${KINDS[kind]} পরীক্ষার সময়সূচি`, center);
  pdf.fontSize(11).text(COPIES[copy], center);
  pdf.fillColor("#4a5b6e").font("regular").fontSize(10);
  if (heading?.department) pdf.text(heading.department, center);
  if (heading?.university) pdf.text(heading.university, center);
  pdf.text(`${termTitle(semester)} | সেশন: ${bangla(session)} | ব্যাচ: ${bangla(batch)}`, center);
  rule(pdf.y + 2, NAVY, 1.2);
  pdf.y += 10;
  pdf.x = MARGIN;

  const columns = [
    { title: "তারিখ ও বার", share: named ? 0.17 : 0.25, center: true },
    { title: "সময়", share: named ? 0.17 : 0.25, center: true },
    { title: "কোর্স", share: named ? 0.28 : 0.5 },
  ];
  if (named) columns.push({ title: "পরিদর্শক", share: 0.38 });
  table(
    columns,
    exams.map((exam) => [
      `${dateOf(exam.day)}\n${DAYS[new Date(`${exam.day}T00:00:00Z`).getUTCDay()]}`,
      timeOf(exam),
      `${exam.course?.course_code || ""}\n${exam.course?.course_name || ""}`,
      ...(named ? [invigilatorsOf(exam)] : []),
    ]),
  );

  const updated = dateOf(wallClock(updatedAt).day);
  return finish((page, count) => `${COPIES[copy]}, হালনাগাদ ${updated}। পৃষ্ঠা ${bangla(`${page}/${count}`)}`, "#555555");
}

export { renderRoutine };
