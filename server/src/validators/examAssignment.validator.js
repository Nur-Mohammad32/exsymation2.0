import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId").toLowerCase();

// Admin only. More than one teacher when a course is taught jointly.
const courseTeachersSchema = z.object({
  batch: objectId,
  semester: z.number().int().min(1).max(10),
  teachers: z.array(objectId).max(4),
});

// The first examiner is the course teacher, recorded by the admin, so it is not accepted here.
const assignmentSchema = z.object({
  secondExaminer: objectId.nullable(),
  // Optional: only needed when the first two examiners' marks differ too much.
  thirdExaminer: z
    .object({ teacher: objectId, studentCount: z.number().int().min(0).optional() })
    .nullable(),
});

const tabulatorsSchema = z.object({ tabulator1: objectId, tabulator2: objectId });

export { objectId, courseTeachersSchema, assignmentSchema, tabulatorsSchema };
