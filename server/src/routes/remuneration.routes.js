import { Router } from "express";

import { getRates, putRates } from "../controllers/proceedings.controller.js";
import {
  protectTeacher,
  requireChairmanStrict,
  requirePasswordChanged,
} from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { ratesSchema } from "../validators/proceedings.validator.js";

const router = Router();

// Payment rates only. Individual bills are a later feature.
router.use(protectTeacher, requirePasswordChanged, requireChairmanStrict);

router.get("/rates", getRates);
router.put("/rates", validate(ratesSchema), putRates);

export default router;
