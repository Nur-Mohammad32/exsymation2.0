// The sections of the কার্যবিবরণী, in the order of the department's sample. The PDF,
// the edit form and the checks are all built from this list.
// Column: [key, title, share of the width, { fixed, center }]. Fixed cells come from
// stored assignments and cannot be typed over. `open` sections let the chairman add
// and remove rows.
export const SECTIONS = [
  {
    key: "moderators",
    title: "প্রশ্নপত্র পরিমার্জনা (স্নাতক সম্মান, স্নাতকোত্তর, এমফিল)",
    label: "Question moderation",
    open: true,
    list: true,
    columns: [["name", "শিক্ষকের নাম", 1]],
  },
  {
    key: "stencils",
    title: "স্টেনসিল টাইপ",
    label: "Stencil typing",
    open: true,
    columns: [["name", "শিক্ষকের নাম", 0.56], ["number", "স্টেনসিল নম্বর", 0.3, { center: true }]],
  },
  {
    key: "tabulators",
    title: "ট্যাবুলেটর",
    label: "Tabulators",
    columns: [["name", "শিক্ষকের নাম", 0.86, { fixed: true }]],
  },
  {
    key: "practical",
    title: "স্নাতক / স্নাতকোত্তর ব্যবহারিক",
    label: "Practical exams",
    unnumbered: true,
    columns: [
      ["course", "কোর্স", 0.2, { fixed: true, center: true }],
      ["name", "পরিদর্শকের নাম", 0.4, { fixed: true }],
      ["time", "সময় (ঘণ্টা)", 0.4],
    ],
  },
  {
    key: "viva",
    title: "মৌখিক (পরীক্ষার্থী সংখ্যা)",
    label: "Viva",
    open: true,
    columns: [["name", "নাম", 0.48], ["role", "পরিচয়", 0.38]],
  },
  {
    key: "labCourses",
    title: "ব্যবহারিক কোর্স অনুশীলনী পরীক্ষা",
    label: "Practical course exercises",
    unnumbered: true,
    columns: [
      ["course", "কোর্সের নাম", 0.22, { fixed: true, center: true }],
      ["credit", "ক্রেডিট", 0.16, { fixed: true, center: true }],
      ["name", "নাম", 0.42, { fixed: true }],
      ["students", "ছাত্র সংখ্যা", 0.2, { center: true }],
    ],
  },
  {
    key: "fieldReports",
    title: "ফিল্ড রিপোর্ট",
    label: "Field report",
    open: true,
    columns: [["description", "বিবরণ", 0.46], ["remark", "মন্তব্য", 0.4, { optional: true }]],
  },
  {
    key: "misc",
    title: "বিবিধ",
    label: "Miscellaneous",
    open: true,
    columns: [["description", "বিবরণ", 0.46], ["remark", "মন্তব্য", 0.4, { optional: true }]],
  },
].map((section) => ({
  open: false,
  ...section,
  // Rows that name a person also hold `teacher`, the account the document is sent to.
  person: section.columns.some(([key]) => key === "name"),
  columns: section.columns.map(([key, title, share, flags]) => ({
    key,
    title,
    share,
    fixed: false,
    center: false,
    optional: false,
    ...flags,
  })),
}));

const YEARS = ["প্রথম বর্ষ", "দ্বিতীয় বর্ষ", "তৃতীয় বর্ষ", "চতুর্থ বর্ষ", "স্নাতকোত্তর"];

export const bangla = (value) => String(value).replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[digit]);

export const termTitle = (semester) =>
  `${YEARS[Math.ceil(semester / 2) - 1]} ${semester % 2 ? "প্রথম" : "দ্বিতীয়"} সেমিস্টার`;
