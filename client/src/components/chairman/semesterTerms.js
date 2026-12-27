// Each exam committee serves a fixed two-semester term:
// (1,2), (3,4), (5,6), (7,8), (9,10). The stored `semester` is the first one.
export const SEMESTER_TERMS = [
  { start: 1, end: 2 },
  { start: 3, end: 4 },
  { start: 5, end: 6 },
  { start: 7, end: 8 },
  { start: 9, end: 10 },
];

export const START_SEMESTERS = SEMESTER_TERMS.map((term) => term.start);

export function termOfSemester(semester) {
  const value = Number(semester);
  return SEMESTER_TERMS.find((term) => value >= term.start && value <= term.end) || null;
}

export function startOfTerm(semester) {
  return termOfSemester(semester)?.start ?? null;
}

export function termLabel(semester) {
  const term = termOfSemester(semester);
  return term ? `Semesters ${term.start} & ${term.end}` : `Semester ${semester}`;
}

// Stored starting semesters of committees that would overlap the given term.
export function overlappingTermStarts(start) {
  return [start - 1, start, start + 1].filter((value) => value >= 1 && value <= 10);
}

const LEVELS = {
  1: "Honours 1st Year",
  3: "Honours 2nd Year",
  5: "Honours 3rd Year",
  7: "Honours 4th Year",
  9: "Masters",
};

export function academicLevel(semester) {
  return LEVELS[startOfTerm(semester)] || "—";
}
