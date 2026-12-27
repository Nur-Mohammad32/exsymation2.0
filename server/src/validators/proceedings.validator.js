import { z } from "zod";

import { objectId } from "./examAssignment.validator.js";
import { amount } from "./paymentRate.validator.js";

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

export { revisionSchema, editSchema };
