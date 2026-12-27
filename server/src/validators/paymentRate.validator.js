import { z } from "zod";

import { DUTY_KEYS, UNIT_KEYS } from "../config/duties.js";

// At most two decimals, compared in paisa.
const amount = z
  .number()
  .min(0)
  .max(10_000_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "Use at most two decimals");

const ratesSchema = z.object({
  rates: z
    .array(z.object({ duty: z.enum(DUTY_KEYS), unit: z.enum(UNIT_KEYS), rate: amount.nullable() }))
    .min(1)
    .max(DUTY_KEYS.length),
});

export { amount, ratesSchema };
