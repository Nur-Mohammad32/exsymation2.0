// TEMPORARY sample bill. The department has not given the final format, so everything
// that decides what a bill contains is in this file. A saved bill keeps its own copy of
// the lines and the version below, so changing this never alters earlier bills.
export const BILL_VERSION = "sample-1";

const latin = (value) => String(value).replace(/[০-৯]/g, (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit));
const count = (value) => Number(latin(value || "")) || null;

// Section of the কার্যবিবরণী -> how one of its rows becomes a bill line.
// duty: whose rate, set by the admin, is used. Without one the rate stays empty.
// Students: how many to count when that rate is per student.
export const BILL_LINES = {
  moderators: { duty: "questionModerator" },
  stencils: { duty: "stencilTyping", detail: (row) => row.number },
  tabulators: { duty: "tabulator" },
  practical: {
    duty: "labInvigilator",
    detail: (row) => [row.course, row.time].filter(Boolean).join(", "),
  },
  viva: { duty: "vivaExaminer", detail: (row) => row.role, students: (row, doc) => count(doc.vivaCount) },
  labCourses: {
    duty: "labCourseTeacher",
    detail: (row) => row.course,
    students: (row) => count(row.students),
  },
};

export function quantityOf(unit, section, row, doc) {
  if (unit === "student") {
    const { students } = BILL_LINES[section];
    return students ? students(row, doc) : doc.snapshot.students;
  }
  if (unit === "exam") {
    return doc.snapshot.exams.filter(
      (exam) =>
        exam.kind === "lab" &&
        exam.code === row.course &&
        exam.invigilators.some((person) => person.teacher === row.teacher)
    ).length;
  }
  return 1;
}
