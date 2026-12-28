// Every paid duty, and how its quantity can be counted. No amounts live here:
// rates are entered by the admin and start empty.
export const UNITS = {
  person: "per person",
  course: "per course",
  student: "per student",
  exam: "per exam",
};

export const DUTIES = {
  committeeChairman: { label: "Exam Committee Chairman", units: ["person", "student"] },
  internalMember: { label: "Internal Member", units: ["person", "student"] },
  externalMember: { label: "External Member", units: ["person", "student"] },
  questionSetter: { label: "Question Setting", units: ["course"] },
  firstExaminer: { label: "First Examiner", units: ["course", "student"] },
  secondExaminer: { label: "Second Examiner", units: ["course", "student"] },
  thirdExaminer: { label: "Third Examiner", units: ["course", "student"] },
  tabulator: { label: "Tabulator", units: ["person", "student"] },
  theoryInvigilator: { label: "Theory Invigilator", units: ["exam"] },
  labInvigilator: { label: "Lab Invigilator", units: ["exam"] },
  questionModerator: { label: "Question Moderation", units: ["person"] },
  stencilTyping: { label: "Stencil Typing", units: ["person"] },
  vivaExaminer: { label: "Viva Examiner", units: ["person", "student"] },
  labCourseTeacher: { label: "Practical Course Teacher", units: ["course", "student"] },
};

export const DUTY_KEYS = Object.keys(DUTIES);
export const UNIT_KEYS = Object.keys(UNITS);
