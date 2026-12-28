import { z } from "zod";

import { START_SEMESTERS } from "../services/committeeEligibility.js";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId");

const externalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  institution: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(20).optional(),
});

const committeeStatus = z.enum(["active", "completed", "inactive"]);

const committeeStatusSchema = z.object({ status: committeeStatus });

const committeeCreateSchema = z.object({
  chairman: objectId,
  member1: objectId,
  member2: objectId,
  // A committee has exactly four members: chairman, two teachers and one external.
  external: externalSchema,
  session: objectId,
  // First semester of a fixed two-semester term (1 & 2, 3 & 4, ..., 9 & 10).
  semester: z.number().int().refine((value) => START_SEMESTERS.includes(value), {
    message: "Select a semester term: 1 & 2, 3 & 4, 5 & 6, 7 & 8, or 9 & 10",
  }),
  start: z.string().datetime(),
  end: z.string().datetime(),
});

const committeeUpdateSchema = committeeCreateSchema
  .partial()
  .extend({
    // Tabulators are not accepted here: the Exam Committee Chairman assigns them.
    status: committeeStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

const chairmanChangeSchema = z.object({
  newTeacherId: objectId,
});

// Printed on the bill form.
const billDetails = {
  nameBangla: z.string().trim().max(120).optional(),
  designation: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
};
const teacherUpdateSchema = z.object(billDetails).refine((value) => Object.keys(value).length > 0, {
  message: "At least one field is required",
});

const teacherCreateSchema = z.object({
  ...billDetails,
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(20).optional(),
  nid: z.string().max(100).optional(),
  photo: z.string().max(1024).optional(),
  tempPassword: z.string().min(8).max(72),
});

const teachersBulkSchema = z.object({
  teachers: z.array(teacherCreateSchema).min(1).max(100),
});

// Single object OR { teachers: [...] } — supports one or many in one route.
const teachersCreateUnion = z.union([teacherCreateSchema, teachersBulkSchema]);

export {
  committeeCreateSchema,
  committeeUpdateSchema,
  committeeStatusSchema,
  externalSchema,
  chairmanChangeSchema,
  teacherCreateSchema,
  teachersBulkSchema,
  teachersCreateUnion,
  teacherUpdateSchema,
};
