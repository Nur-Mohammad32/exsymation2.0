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
import {
  requireCommitteeAccess,
  requireCommitteeChairman,
} from "../middlewares/committee.middleware.js";
import {
  getAssignments,
  listTeachers,
  putAssignment,
  putTabulators,
} from "../controllers/examAssignment.controller.js";
import { assignmentSchema, tabulatorsSchema } from "../validators/examAssignment.validator.js";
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

// Examination work — every member can read, only the committee's own chairman can write.
router.get("/:id/assignments", requireCommitteeAccess, getAssignments);
router.get("/:id/teachers", requireCommitteeChairman, listTeachers);
router.put(
  "/:id/assignments/:courseId",
  requireCommitteeChairman,
  validate(assignmentSchema),
  putAssignment
);
router.put("/:id/tabulators", requireCommitteeChairman, validate(tabulatorsSchema), putTabulators);

// Chairman handover moved to admin-only: POST /api/admin/chairmen/change.

export default router;
