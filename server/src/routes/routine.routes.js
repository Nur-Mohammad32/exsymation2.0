import { Router } from "express";

import { downloadCopy } from "../controllers/routine.controller.js";
import { protectTeacher, requirePasswordChanged } from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { copySchema } from "../validators/routine.validator.js";

const router = Router();

router.use(protectTeacher, requirePasswordChanged);

// The published routine of one semester as a PDF, for its invigilators and its exam committee.
router.get("/:session/:semester/:kind/:copy", validate(copySchema, "params"), downloadCopy);

export default router;
