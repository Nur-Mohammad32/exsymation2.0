import { SECTIONS, bangla, termTitle } from "../config/proceedingsLayout.js";
import { MARGIN, NAVY, openPdf } from "./pdfPage.js";
import { wallClock } from "../utils/timezone.js";

const NUMBER_SHARE = 0.14;

function renderProceedings(doc) {
  const { snapshot } = doc;
  const official = doc.status === "published";
  const title = `কার্যবিবরণী - Batch ${snapshot.batch}, Semester ${snapshot.semester}`;
  const { pdf, width, right, bottom, rule, table, finish } = openPdf(title);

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

  const label = official
    ? `সংস্করণ ${doc.version}, প্রেরণ ${wallClock(doc.publishedAt).day}`
    : `খসড়া, চূড়ান্ত নয়। সংস্করণ ${doc.version}.${doc.revision}`;
  return finish(
    (page, count) => bangla(`${label}। পৃষ্ঠা ${page}/${count}`),
    official ? "#555555" : "#b00020"
  );
}

export { renderProceedings };
