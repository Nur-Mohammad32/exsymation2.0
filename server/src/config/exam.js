// Invigilators needed per exam, as "min-max". Provisional rules, so they can be
// changed in .env without touching code.
function range(value, fallback) {
  const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(value || "");
  if (!match) return fallback;
  const min = Number(match[1]);
  const max = Number(match[2] ?? match[1]);
  return min >= 1 && max >= min ? { min, max } : fallback;
}

export function invigilatorLimits(kind) {
  return kind === "lab"
    ? range(process.env.INVIGILATORS_LAB, { min: 6, max: 6 })
    : range(process.env.INVIGILATORS_THEORY, { min: 5, max: 6 });
}
