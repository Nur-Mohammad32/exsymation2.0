import { z } from "zod";

import { SECTIONS } from "../config/proceedingsLayout.js";

const revisionSchema = z.object({ revision: z.number().int().min(1) });
const generateSchema = z.object({ semester: z.number().int().min(1).max(10) });

const teacher = z.union([z.literal(""), z.string().regex(/^[a-f0-9]{24}$/i, "Invalid teacher id")]).default("");
const cell = z.string().trim().max(300).default("");
const sectionRows = ({ columns, person }) => {
  const cells = Object.fromEntries(columns.map(({ key }) => [key, cell]));
  return z.array(z.object(person ? { teacher, ...cells } : cells)).max(300);
};

const editSchema = revisionSchema.extend({
  university: z.string().trim().max(200),
  department: z.string().trim().max(200),
  vivaCount: z.string().trim().regex(/^[0-9০-৯]{0,5}$/, "Enter the number of examinees as a number"),
  sections: z.object(Object.fromEntries(SECTIONS.map((section) => [section.key, sectionRows(section)]))),
});

export { revisionSchema, generateSchema, editSchema };
