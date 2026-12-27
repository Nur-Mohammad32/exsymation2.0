import { z } from "zod";

import { DUTY_KEYS, UNIT_KEYS } from "../config/duties.js";
import { objectId } from "./examAssignment.validator.js";

// At most two decimals, compared in paisa.
const amount = z
  .number()
  .min(0)
  .max(10_000_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "Use at most two decimals");

const revisionSchema = z.object({ revision: z.number().int().min(1) });

const editSchema = revisionSchema.extend({
  university: z.string().trim().max(200),
  department: z.string().trim().max(200),
  remarks: z.string().trim().max(3000),
  lines: z
    .array(
      z.object({
        _id: objectId,
        quantity: z.number().min(0).max(100_000).nullable(),
        rate: amount.nullable(),
      })
    )
    .max(1000),
});

const ratesSchema = z.object({
  rates: z
    .array(z.object({ duty: z.enum(DUTY_KEYS), unit: z.enum(UNIT_KEYS), rate: amount.nullable() }))
    .min(1)
    .max(DUTY_KEYS.length),
});

export { revisionSchema, editSchema, ratesSchema };
