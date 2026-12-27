import { bangla, termTitle } from "../config/proceedingsLayout.js";
import { wallClock } from "../utils/timezone.js";
import { MARGIN, NAVY, openPdf } from "./pdfPage.js";

// Temporary sample layout, until the department gives the real bill format.
const COLUMNS = [
  { title: "ক্রমিক", share: 0.09, center: true },
  { title: "দায়িত্ব", share: 0.33 },
  { title: "বিবরণ", share: 0.2 },
  { title: "পরিমাণ", share: 0.12, center: true },
  { title: "হার (টাকা)", share: 0.12, center: true },
  { title: "মোট (টাকা)", share: 0.14, center: true },
];
const money = (value) => (value === null ? "নির্ধারিত নয়" : bangla(value.toFixed(2)));

function renderBill(bill) {
  const { header, items, total, complete } = bill;
  const { pdf, width, right, bottom, rule, table, finish } = openPdf(`Bill - ${header.name}`);
  const center = { width, align: "center" };

  pdf.fillColor(NAVY).font("bold").fontSize(17).text("পারিশ্রমিক বিল", center);
  pdf.fillColor("#b00020").fontSize(10).text("নমুনা, চূড়ান্ত ফরম্যাট নয়", center);
  pdf.fillColor("#4a5b6e").font("regular");
  if (header.department) pdf.text(header.department, center);
  if (header.university) pdf.text(header.university, center);
  pdf.text(`${termTitle(header.semester)} | সেশন: ${bangla(header.session)}`, center);
  rule(pdf.y + 2, NAVY, 1.2);
  pdf.y += 10;
  pdf.fillColor("#111111").fontSize(10.5).text(`নাম: ${header.name}`, MARGIN, pdf.y, { width });
  pdf.text(`ব্যাচ: ${bangla(header.batch)}`, { width });
  pdf.y += 6;

  table(
    COLUMNS,
    items.map((item, i) => [
      bangla(i + 1),
      item.label,
      item.detail,
      item.quantity === null ? "নির্ধারিত নয়" : bangla(item.quantity),
      money(item.rate),
      money(item.amount),
    ])
  );
  pdf.y += 6;
  pdf.fillColor(NAVY).font("bold").fontSize(11);
  pdf.text(`সর্বমোট: ${money(total)} টাকা`, MARGIN, pdf.y, { width, align: "right" });
  if (!complete) {
    pdf.fillColor("#b00020").font("regular").fontSize(9);
    pdf.text("কিছু হার বা পরিমাণ এখনও নির্ধারিত নয়, তাই মোট অসম্পূর্ণ।", MARGIN, pdf.y, { width, align: "right" });
  }

  if (pdf.y + 60 > bottom) pdf.addPage();
  const y = pdf.y + 40;
  pdf.moveTo(right - 180, y).lineTo(right, y).lineWidth(0.9).strokeColor(NAVY).stroke();
  pdf.fillColor("#333333").font("regular").fontSize(9.5);
  pdf.text("শিক্ষকের স্বাক্ষর", right - 180, y + 2, { width: 180, align: "center" });

  const day = wallClock(bill.updatedAt).day;
  return finish((page, count) => bangla(`নমুনা বিল, তৈরি ${day}। পৃষ্ঠা ${page}/${count}`), "#555555");
}

export { renderBill };
