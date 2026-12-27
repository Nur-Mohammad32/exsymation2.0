import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

// Hind Siliguri covers both Bangla and Latin text (licence: assets/fonts/OFL.txt).
const font = (name) => fileURLToPath(new URL(`../assets/fonts/${name}.ttf`, import.meta.url));
const MARGIN = 40;
const NAVY = "#12304d";
const LINE = "#8fa3bd";

// An A4 document with the tools shared by the কার্যবিবরণী and the bill.
function openPdf(title) {
  const pdf = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true, info: { Title: title } });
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

  // Writes the footer on every page. text(page, count) returns its line.
  function finish(text, color) {
    const { start, count } = pdf.bufferedPageRange();
    for (let i = start; i < start + count; i += 1) {
      pdf.switchToPage(i);
      // Writing below the margin would otherwise add a page.
      pdf.page.margins.bottom = 0;
      pdf
        .font("regular")
        .fontSize(8)
        .fillColor(color)
        .text(text(i + 1, count), MARGIN, pdf.page.height - MARGIN + 4, { width, align: "center" });
    }
    pdf.end();
    return finished;
  }

  return { pdf, width, right, bottom, rule, table, finish };
}

export { MARGIN, NAVY, openPdf };
