import { z } from "zod";

import { START_SEMESTERS } from "../services/committeeEligibility.js";
import { externalSchema } from "./committee.validator.js";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId");

// The committee record stores no free-text name, description, or exam links:
// the identifier is derived from the batch and semester, and the end date
// falls back to one month after the formation date when it is not supplied.
const createChairmanCommitteeSchema = z.object({
  chairman: objectId,
  member1: objectId,
  member2: objectId,
  external: externalSchema,
  session: objectId,
  // First semester of a fixed two-semester term (1 & 2, 3 & 4, ..., 9 & 10).
  semester: z.number().int().refine((value) => START_SEMESTERS.includes(value), {
    message: "Select a semester term: 1 & 2, 3 & 4, 5 & 6, 7 & 8, or 9 & 10",
  }),
  start: z.string().datetime(),
  end: z.string().datetime().optional(),
});

export { createChairmanCommitteeSchema };
