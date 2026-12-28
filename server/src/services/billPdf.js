import { BILL_ROWS } from "../config/billTemplate.js";
import { bangla } from "../config/proceedingsLayout.js";
import { MARGIN, openPdf } from "./pdfPage.js";

const INK = "#111111";
const COLUMNS = [
  { key: "title", title: "কাজের নাম", share: 0.29 },
  { key: "department", title: "বিভাগ", share: 0.08 },
  { key: "course", title: "কোর্স নং", share: 0.11 },
  { key: "copies", title: "উত্তরপত্র/থিসিস/প্রজেক্ট/স্টেনসিল সংখ্যা", share: 0.14 },
  { key: "members", title: "মোট দিন/পরিক্ষার্থী/সদস্য সংখ্যা", share: 0.13 },
  { key: "hours", title: "কত ঘণ্টার পরীক্ষা", share: 0.12 },
  { key: "amount", title: "টাকার পরিমাণ", share: 0.13 },
];
const ORDINALS = ["১ম", "২য়", "৩য়", "৪র্থ"];
const money = (value) => bangla(value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function examName(semester) {
  const half = `${ORDINALS[(semester - 1) % 2]} সেমিস্টার`;
  return semester > 8 ? `${half} স্নাতকোত্তর` : `${ORDINALS[Math.ceil(semester / 2) - 1]} পর্ব ${half} স্নাতক`;
}

// The paper form, filled in from the saved bill. Whatever the system does not know stays blank for the pen: an amount
// without a rate, the register numbers, the bank account, the year and the office's own part.
function renderBill(bill) {
  const { header, items, total, complete } = bill;
  const { pdf, width, right, bottom, finish } = openPdf(`Bill - ${header.name}`);
  const exam = examName(header.semester);
  const dots = (length) => ".".repeat(length);
  const line = (x1, y1, x2, y2) => pdf.moveTo(x1, y1).lineTo(x2, y2).lineWidth(0.8).strokeColor(INK).stroke();
  const write = (text, x, y, size, options = {}, bold = false) =>
    pdf
      .font(bold ? "bold" : "regular")
      .fontSize(size)
      .fillColor(INK)
      .text(text, x, y, options);
  const centered = (text, x, y, size, boxWidth, bold) =>
    write(text, x, y, size, { width: boxWidth, align: "center" }, bold);

  // Letterhead
  let y = MARGIN - 8;
  centered("জাহাঙ্গীরনগর বিশ্ববিদ্যালয়", MARGIN, y, 13, width, true);
  centered("সাভার, ঢাকা।", MARGIN, y + 19, 10, width);
  line(MARGIN + width * 0.37, y + 37, MARGIN + width * 0.63, y + 37);
  pdf
    .rect(right - 150, y, 150, 24)
    .lineWidth(0.8)
    .strokeColor(INK)
    .stroke();
  write(`রেজিঃ নং ${dots(14)} পৃষ্ঠা নং ${dots(12)}`, right - 150, y + 30, 9, { width: 150, lineBreak: false });
  write(`তারিখঃ ${dots(45)}`, right - 150, y + 45, 9, { width: 150, lineBreak: false });
  write(`স্মারক সংখ্যাঃ জাবি পানিঅ ${dots(36)}`, MARGIN, y + 45, 9, { lineBreak: false });
  y += 63;
  centered("পরীক্ষা সংক্রান্ত কাজের পারিতোষিক বিল ফরম – ১", MARGIN, y, 11, width, true);
  line(MARGIN, y + 17, right, y + 17);
  centered("(পরীক্ষা কমিটির সভাপতির মাধ্যমে পরীক্ষা নিয়ন্ত্রকের অফিসে পাঠাতে হবে)", MARGIN, y + 18, 9, width);

  // Who
  y += 36;
  const valueX = MARGIN + 150;
  for (const [label, value] of [
    ["পরীক্ষকের নাম  (বাংলায়)", header.nameBangla],
    ["     (ইংরেজিতে বড় অক্ষরে)", header.name.toUpperCase()],
    ["পদবী ও পূর্ণ ঠিকানা", [header.designation, header.address].filter(Boolean).join(", ")],
  ]) {
    write(label, MARGIN, y, 9.5);
    write(`: ${value || dots(100)}`, valueX, y, 9.5, { width: right - valueX });
    y = Math.max(pdf.y, y + 15);
  }

  // What
  y += 5;
  write(`${dots(14)} সনের ${exam} পরীক্ষা সংক্রান্ত কাজের বিস্তারিত বিবরণ:`, MARGIN, y, 10, { width }, true);
  y = pdf.y + 2;
  let x = MARGIN;
  const cellOf = {};
  for (const { key, share } of COLUMNS) {
    cellOf[key] = { x, width: share * width };
    x += share * width;
  }
  const amountX = cellOf.amount.x;

  // cells: [{ key, to (last column joined), text }]. Every line of a row keeps its height in all cells.
  function drawRow(cells, { bold = false, size = 9, min = 18.5 } = {}) {
    pdf.font(bold ? "bold" : "regular").fontSize(size);
    const boxes = cells.map(({ key, to = key, text, align = "center" }) => ({
      text: text || " ",
      align,
      x: cellOf[key].x,
      width: cellOf[to].x + cellOf[to].width - cellOf[key].x,
    }));
    const height = Math.max(min, ...boxes.map((box) => pdf.heightOfString(box.text, { width: box.width - 6 }) + 3));
    if (y + height > bottom) {
      pdf.addPage();
      y = MARGIN;
    }
    for (const box of boxes) {
      pdf.rect(box.x, y, box.width, height).lineWidth(0.7).strokeColor(INK).stroke();
      write(box.text, box.x + 3, y + 1.5, size, { width: box.width - 6, align: box.align }, bold);
    }
    y += height;
  }

  drawRow(
    COLUMNS.map(({ key, title }) => ({ key, text: title })),
    { bold: true, size: 8.5 },
  );
  for (const { key: rowKey, title, merge } of BILL_ROWS) {
    const lines = items.filter((item) => item.row === rowKey);
    const row = [];
    // One printed row for each course, under a single title.
    const shown = lines.length > 0 ? lines : [null];
    shown.forEach((item, index) => {
      const cells = [{ key: "title", text: index === 0 ? title : "", align: "left" }];
      for (const { key } of COLUMNS.slice(1, -1)) {
        if (merge?.[1] === key) continue;
        cells.push({ key, to: merge?.[0] === key ? merge[1] : key, text: bangla(item?.cells[key] || "").trim() });
      }
      cells.push({ key: "amount", text: item && item.amount !== null ? money(item.amount) : "", align: "right" });
      row.push(cells);
    });
    // Course codes are printed exactly as stored.
    row.forEach((cells, index) => {
      const course = cells.find((cell) => cell.key === "course");
      if (course && shown[index]) course.text = shown[index].cells.course;
      drawRow(cells);
    });
  }
  drawRow([
    { key: "title", text: "আনুষঙ্গিক খরচ", align: "left" },
    { key: "department", to: "hours", text: "রশিদ নং\nখরচের রশিদ সংযুক্ত করতে হবে", align: "left" },
    { key: "amount", text: "" },
  ]);
  if (y + 215 > bottom + 14) {
    pdf.addPage();
    y = MARGIN;
  }
  pdf.rect(amountX, y, cellOf.amount.width, 18.5).lineWidth(0.7).strokeColor(INK).stroke();
  write("মোট টাকা", MARGIN, y + 1.5, 9.5, { width: amountX - MARGIN - 10, align: "right" }, true);
  if (complete) {
    write(money(total), amountX + 3, y + 1.5, 9.5, { width: cellOf.amount.width - 6, align: "right" }, true);
  }

  // Signatures
  y += 55;
  const signWidth = 235;
  line(MARGIN, y, MARGIN + signWidth, y);
  line(right - 150, y, right, y);
  centered("সভাপতির প্রতিস্বাক্ষর (তারিখসহ)", MARGIN, y + 1, 9, signWidth);
  centered(header.chairman, MARGIN, y + 14, 9, signWidth, true);
  centered(`${exam} পরীক্ষা কমিটি`, MARGIN, y + 27, 9, signWidth);
  if (header.department) centered(`${header.department}, জাবি।`, MARGIN, y + 40, 9, signWidth);
  centered("পরীক্ষকের স্বাক্ষর", right - 150, y + 1, 9, 150);

  // For the office
  y += 66;
  line(MARGIN, y, right, y);
  y += 8;
  // The space keeps the Bangla suffix whole after an English name.
  const payee = header.nameBangla ? `${header.nameBangla}-কে` : `${header.name} -কে`;
  write(`জনাব ${payee} ${dots(34)} টাকা কথায়ঃ ${dots(56)} টাকা মাত্র প্রদান করা যেতে পারে।`, MARGIN, y, 9, { width });
  y = pdf.y + 4;
  write("সমুদয় টাকা বুঝে পেলাম।", MARGIN + 50, y, 9);
  const foot = y + 44;
  line(MARGIN, foot, MARGIN + 150, foot);
  pdf
    .rect(MARGIN + width / 2 - 40, foot - 34, 80, 38)
    .lineWidth(0.8)
    .strokeColor(INK)
    .stroke();
  centered("রাজস্ব টিকেট", MARGIN + width / 2 - 40, foot - 23, 9, 80);
  line(right - 150, foot, right, foot);
  centered("উপ-পরীক্ষা নিয়ন্ত্রক", right - 150, foot + 1, 9, 150);

  return finish((page, count) => (count > 1 ? bangla(`পৃষ্ঠা ${page}/${count}`) : ""), "#555555");
}

export { renderBill };
