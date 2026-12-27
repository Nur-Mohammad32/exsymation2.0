import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId").toLowerCase();

const assignmentSchema = z.object({
  // More than one when a course is taught jointly.
  firstExaminers: z.array(objectId).min(1, "Select the first examiner").max(4),
  secondExaminer: objectId.nullable(),
  // Optional: only needed when the first two examiners' marks differ too much.
  thirdExaminer: z
    .object({ teacher: objectId, studentCount: z.number().int().min(0).optional() })
    .nullable(),
});

const tabulatorsSchema = z.object({ tabulator1: objectId, tabulator2: objectId });

export { objectId, assignmentSchema, tabulatorsSchema };
