import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

import { SECTIONS, bangla, termTitle } from "../config/proceedingsLayout.js";
import { wallClock } from "../utils/timezone.js";

// Hind Siliguri covers both Bangla and Latin text (licence: assets/fonts/OFL.txt).
const font = (name) => fileURLToPath(new URL(`../assets/fonts/${name}.ttf`, import.meta.url));
const MARGIN = 40;
const NUMBER_SHARE = 0.14;
const NAVY = "#12304d";
const LINE = "#8fa3bd";

function renderProceedings(doc) {
  const { snapshot } = doc;
  const official = doc.status === "published";
  const pdf = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `কার্যবিবরণী - Batch ${snapshot.batch}, Semester ${snapshot.semester}` },
  });
  const chunks = [];
  const finished = new Promise((resolve, reject) => {
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  pdf.registerFont("regular", font("HindSiliguri-Regular"));
  pdf.registerFont("bold", font("HindSiliguri-Bold"));

  const width = pdf.page.width - MARGIN * 2;
  const right = MARGIN + width;
  const bottom = pdf.page.height - MARGIN - 14;
  const rule = (y, color, weight) =>
    pdf.moveTo(MARGIN, y).lineTo(right, y).lineWidth(weight).strokeColor(color).stroke();

  function table(columns, rows) {
    const sizes = columns.map((column) => column.share * width);
    const drawRow = (cells, header) => {
      const face = () => pdf.font(header ? "bold" : "regular").fontSize(9);
      face();
      const heights = cells.map((cell, i) => pdf.heightOfString(cell || " ", { width: sizes[i] - 10 }));
      const height = Math.max(...heights) + 2;
      if (pdf.y + height > bottom) {
        pdf.addPage();
        if (!header) drawRow(columns.map((column) => column.title), true);
        face();
      }
      const top = pdf.y;
      let x = MARGIN;
      cells.forEach((cell, i) => {
        pdf.rect(x, top, sizes[i], height).lineWidth(0.7).strokeColor(LINE);
        if (header) pdf.fillAndStroke("#f0f4f9", LINE);
        else pdf.stroke();
        pdf.fillColor(header ? NAVY : "#111111").text(cell, x + 5, top + 1.5, {
          width: sizes[i] - 10,
          align: columns[i].center ? "center" : "left",
        });
        x += sizes[i];
      });
      pdf.x = MARGIN;
      pdf.y = top + height;
    };
    drawRow(columns.map((column) => column.title), true);
    for (const row of rows) drawRow(row, false);
  }

  const center = { width, align: "center" };
  pdf.fillColor(NAVY).font("bold").fontSize(17).text("কার্যবিবরণী", center);
  pdf.fillColor("#4a5b6e").font("regular").fontSize(10);
  if (doc.department) pdf.text(doc.department, center);
  if (doc.university) pdf.text(doc.university, center);
  pdf.text(`${termTitle(snapshot.semester)} | সেশন: ${bangla(snapshot.session)}`, center);
  rule(pdf.y + 2, NAVY, 1.2);
  pdf.y += 5;

  SECTIONS.forEach((section, index) => {
    const rows = doc.sections[section.key];
    // Keep a heading together with the start of its table.
    if (pdf.y + 60 > bottom) pdf.addPage();
    pdf.fillColor(NAVY).font("bold").fontSize(10.5);
    pdf.text(`${bangla(index + 1)}. ${section.title}`, MARGIN, pdf.y + 3, { width });
    rule(pdf.y, "#c3d0df", 0.7);
    pdf.y += 3;
    if (section.key === "viva" && doc.vivaCount) {
      pdf.fillColor("#111111").font("bold").fontSize(9);
      pdf.text(`পরীক্ষার্থী সংখ্যা: ${bangla(doc.vivaCount)} জন`, MARGIN, pdf.y, { width });
      pdf.y += 2;
    }
    if (rows.length === 0) {
      pdf.fillColor("#4a5b6e").font("regular").fontSize(9).text("প্রযোজ্য নয়", MARGIN, pdf.y, { width });
    } else if (section.list) {
      pdf.fillColor("#111111").font("regular").fontSize(9);
      rows.forEach((row, i) => {
        if (pdf.y + 14 > bottom) pdf.addPage();
        pdf.text(`${bangla(i + 1)}. ${row.name}`, MARGIN + 8, pdf.y, { width: width - 8 });
      });
    } else {
      // Names and course codes are printed exactly as stored.
      const cells = (row) =>
        section.columns.map(({ key }) =>
          key === "name" || key === "course" ? row[key] : bangla(row[key] ?? "")
        );
      const numbered = !section.unnumbered;
      table(
        numbered
          ? [{ title: "ক্রমিক", share: NUMBER_SHARE, center: true }, ...section.columns]
          : section.columns,
        rows.map((row, i) => (numbered ? [bangla(i + 1), ...cells(row)] : cells(row)))
      );
    }
    pdf.y += 3;
  });

  if (pdf.y + 50 > bottom) pdf.addPage();
  const signY = pdf.y + 28;
  const signWidth = width * 0.4;
  pdf.fillColor("#333333").font("regular").fontSize(9.5);
  for (const [x, title] of [
    [MARGIN, "সভাপতি, পরীক্ষা কমিটি"],
    [right - signWidth, "সদস্য-সচিব / পরীক্ষা নিয়ন্ত্রক"],
  ]) {
    pdf.moveTo(x, signY).lineTo(x + signWidth, signY).lineWidth(0.9).strokeColor(NAVY).stroke();
    pdf.text(title, x, signY + 2, { width: signWidth, align: "center" });
  }

  const { start, count } = pdf.bufferedPageRange();
  const label = official
    ? `সংস্করণ ${doc.version}, প্রকাশ ${wallClock(doc.publishedAt).day}`
    : `খসড়া, চূড়ান্ত নয়। সংস্করণ ${doc.version}.${doc.revision}`;
  for (let i = start; i < start + count; i += 1) {
    pdf.switchToPage(i);
    // Writing below the margin would otherwise add a page.
    pdf.page.margins.bottom = 0;
    pdf
      .font("regular")
      .fontSize(8)
      .fillColor(official ? "#555555" : "#b00020")
      .text(bangla(`${label}। পৃষ্ঠা ${i + 1}/${count}`), MARGIN, pdf.page.height - MARGIN + 4, center);
  }
  pdf.end();
  return finished;
}

export { renderProceedings };
