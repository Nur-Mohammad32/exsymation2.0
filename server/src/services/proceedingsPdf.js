import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

import { DUTIES, UNITS } from "../config/duties.js";
import { wallClock } from "../utils/timezone.js";

// Hind Siliguri covers both Bangla and Latin text (licence: assets/fonts/OFL.txt).
const font = (name) => fileURLToPath(new URL(`../assets/fonts/${name}.ttf`, import.meta.url));
const REGULAR = font("HindSiliguri-Regular");
const BOLD = font("HindSiliguri-Bold");
const MARGIN = 45;
const LEVELS = {
  1: "Honours 1st Year",
  3: "Honours 2nd Year",
  5: "Honours 3rd Year",
  7: "Honours 4th Year",
  9: "Masters",
};

// Whole paisa, so totals never pick up floating-point errors.
const paisa = (line) =>
  line.rate === null || line.quantity === null ? null : Math.round(line.rate * line.quantity * 100);
const money = (value) =>
  value === null
    ? "Not set"
    : (value / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sum = (lines) => lines.reduce((total, line) => total + (paisa(line) ?? 0), 0);

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()];
}

function renderProceedings(doc) {
  const { snapshot } = doc;
  const official = doc.status === "published";
  const pdf = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `কার্যবিবরণী - Batch ${snapshot.batch}` },
  });
  const chunks = [];
  const finished = new Promise((resolve, reject) => {
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  pdf.registerFont("regular", REGULAR).registerFont("bold", BOLD);

  const width = pdf.page.width - MARGIN * 2;
  const bottom = pdf.page.height - MARGIN - 20;
  const ensure = (height) => {
    if (pdf.y + height > bottom) pdf.addPage();
  };

  function heading(text) {
    ensure(70);
    pdf.moveDown(0.7).font("bold").fontSize(12).text(text, MARGIN, pdf.y, { width }).moveDown(0.2);
  }

  // columns: [title, share of the width, align]
  function table(columns, rows) {
    const sizes = columns.map(([, share]) => share * width);
    const titles = columns.map(([title]) => title);
    const drawRow = (cells, bold, isHeader = false) => {
      pdf.font(bold ? "bold" : "regular").fontSize(9);
      const heights = cells.map((cell, i) => pdf.heightOfString(String(cell), { width: sizes[i] - 8 }));
      const height = Math.max(...heights) + 6;
      if (pdf.y + height > bottom) {
        pdf.addPage();
        if (!isHeader) drawRow(titles, true, true);
        pdf.font(bold ? "bold" : "regular").fontSize(9);
      }
      const top = pdf.y;
      let x = MARGIN;
      cells.forEach((cell, i) => {
        pdf.rect(x, top, sizes[i], height).lineWidth(0.5).strokeColor("#999999").stroke();
        pdf
          .fillColor("#000000")
          .text(String(cell), x + 4, top + 3, { width: sizes[i] - 8, align: columns[i][2] || "left" });
        x += sizes[i];
      });
      pdf.x = MARGIN;
      pdf.y = top + height;
    };
    drawRow(titles, true, true);
    for (const row of rows) drawRow(row.cells || row, Boolean(row.bold));
  }

  const semesters = `${snapshot.semester} & ${snapshot.semester + 1}`;
  const center = { width, align: "center" };
  pdf.font("bold").fontSize(15).text(doc.university || "University name not entered", center);
  pdf.font("regular").fontSize(12).text(doc.department || "Department name not entered", center);
  pdf.moveDown(0.4).font("bold").fontSize(20).text("কার্যবিবরণী", center);
  pdf.font("regular").fontSize(10).text("Official Examination Statement", center);

  heading("Examination");
  table(
    [["Batch", 0.15], ["Session", 0.2], ["Academic level", 0.25], ["Semesters", 0.2], ["Students", 0.2]],
    [[snapshot.batch, snapshot.session, LEVELS[snapshot.semester] || "-", semesters, snapshot.students]]
  );

  heading("Exam committee");
  const external = snapshot.external
    ? [snapshot.external.name, snapshot.external.institution].filter(Boolean).join(", ")
    : "-";
  table(
    [["Position", 0.35], ["Name", 0.65]],
    [
      ["Exam Committee Chairman", snapshot.chairman || "-"],
      ...snapshot.internalMembers.map((name) => ["Internal Member", name]),
      ["External Member", external],
      ...snapshot.tabulators.map((name, i) => [`Tabulator ${i + 1}`, name]),
    ]
  );

  heading("Examiners");
  table(
    [["Course", 0.34], ["First Examiner", 0.22], ["Second Examiner", 0.22], ["Third Examiner", 0.22]],
    snapshot.courses.map((row) => [
      `${row.code} ${row.name}`,
      row.first.join(", ") || "-",
      row.second || "-",
      row.third ? `${row.third}${row.thirdCount === null ? "" : ` (${row.thirdCount} scripts)`}` : "-",
    ])
  );

  for (const [kind, title] of [["theory", "Theory examinations"], ["lab", "Lab examinations"]]) {
    const exams = snapshot.exams.filter((row) => row.kind === kind);
    if (exams.length === 0) continue;
    heading(title);
    table(
      [["Date", 0.13], ["Time", 0.14], ["Course", 0.28], ["Invigilators", 0.45]],
      exams.map((row) => [
        row.day,
        [row.startTime, row.endTime].filter(Boolean).join("-"),
        `${row.code} ${row.name}`,
        row.invigilators.join(", "),
      ])
    );
  }

  heading("Payments by person (BDT)");
  const rows = [];
  for (const lines of groupBy(doc.lines, (line) => String(line.teacher || `external:${line.name}`))) {
    lines.forEach((line, i) => {
      rows.push([
        i === 0 ? line.name : "",
        [DUTIES[line.duty].label, line.detail].filter(Boolean).join(": "),
        line.quantity === null ? "Not set" : `${line.quantity} (${UNITS[line.unit]})`,
        money(line.rate === null ? null : Math.round(line.rate * 100)),
        money(paisa(line)),
      ]);
    });
    rows.push({ bold: true, cells: ["", `Total payable to ${lines[0].name}`, "", "", money(sum(lines))] });
  }
  table(
    [["Name", 0.23], ["Responsibility", 0.32], ["Quantity", 0.17], ["Rate", 0.13, "right"], ["Amount", 0.15, "right"]],
    rows
  );

  heading("Financial summary (BDT)");
  table(
    [["Responsibility", 0.5], ["Entries", 0.2, "right"], ["Amount", 0.3, "right"]],
    [
      ...groupBy(doc.lines, (line) => line.duty).map((lines) => [
        DUTIES[lines[0].duty].label,
        lines.length,
        money(sum(lines)),
      ]),
      { bold: true, cells: ["Total", doc.lines.length, money(sum(doc.lines))] },
    ]
  );

  if (doc.remarks) {
    heading("Remarks");
    pdf.font("regular").fontSize(10).text(doc.remarks, MARGIN, pdf.y, { width });
  }

  ensure(80);
  pdf.moveDown(3).font("regular").fontSize(10);
  pdf.text("______________________________", MARGIN, pdf.y, { width });
  pdf.text(snapshot.chairman || "", { width }).text("Exam Committee Chairman", { width });

  const { start, count } = pdf.bufferedPageRange();
  const label = official
    ? `Version ${doc.version}, published ${wallClock(doc.publishedAt).day}`
    : `DRAFT, not official. Version ${doc.version}, revision ${doc.revision}`;
  for (let i = start; i < start + count; i += 1) {
    pdf.switchToPage(i);
    // Writing below the margin would otherwise add a page.
    pdf.page.margins.bottom = 0;
    pdf
      .font("regular")
      .fontSize(8)
      .fillColor(official ? "#555555" : "#b00020")
      .text(`${label}. Page ${i + 1} of ${count}`, MARGIN, pdf.page.height - MARGIN, center);
  }
  pdf.end();
  return finished;
}

export { renderProceedings };
