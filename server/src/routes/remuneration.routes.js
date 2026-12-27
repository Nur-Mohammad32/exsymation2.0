import { Router } from "express";

import { downloadBill, getBills } from "../controllers/bill.controller.js";
import { protectTeacher, requirePasswordChanged } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protectTeacher, requirePasswordChanged);

// Bills are made from a document: POST /api/proceedings/:id/bill.
router.get("/", getBills);
router.get("/:id/pdf", downloadBill);

export default router;
