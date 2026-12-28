import { z } from "zod";

import { objectId } from "./examAssignment.validator.js";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time");
const periodSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid examination date"),
  startTime: time,
  endTime: time,
});

const routineSchema = periodSchema.extend({
  course: objectId,
  invigilators: z
    .array(objectId)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length, "Each invigilator can be added only once"),
});

const availabilitySchema = periodSchema.extend({ exclude: objectId.optional() });
const kindSchema = z.object({ kind: z.enum(["theory", "lab"]) }).loose();

const copySchema = kindSchema.extend({
  session: objectId,
  semester: z.coerce.number().int().min(1).max(10),
  copy: z.enum(["invigilator", "student"]),
});

export { routineSchema, availabilitySchema, kindSchema, copySchema };
