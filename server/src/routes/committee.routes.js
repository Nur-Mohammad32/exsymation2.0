import { Router } from "express";

import {
  createCommittee,
  listCommittees,
  listEligibleChairmen,
  getCommittee,
  updateCommittee,
  updateCommitteeStatus,
  deactivateCommittee,
} from "../controllers/committee.controller.js";
import {
  protectTeacher,
  requireChairmanStrict,
  requirePasswordChanged,
} from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  committeeCreateSchema,
  committeeUpdateSchema,
  committeeStatusSchema,
} from "../validators/committee.validator.js";

const router = Router();

// Deny by default once mustChangePassword.
router.use(protectTeacher, requirePasswordChanged);

// POST /exam-committee — chairman only, verified against DB (token may be stale).
router.post("/", requireChairmanStrict, validate(committeeCreateSchema), createCommittee);
router.get("/eligible-chairmen", requireChairmanStrict, listEligibleChairmen);
router.get("/", listCommittees);
router.get("/:id", getCommittee);

// Committee administration — chairman only, verified against DB.
router.patch("/:id", requireChairmanStrict, validate(committeeUpdateSchema), updateCommittee);
// Also open to the committee's own chairman — the service decides who may do what.
router.patch("/:id/status", validate(committeeStatusSchema), updateCommitteeStatus);
router.delete("/:id", requireChairmanStrict, deactivateCommittee);

// Chairman handover moved to admin-only: POST /api/admin/chairmen/change.

export default router;
