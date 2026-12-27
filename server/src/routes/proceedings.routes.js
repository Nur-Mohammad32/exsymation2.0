import { Router } from "express";

import { createBill } from "../controllers/bill.controller.js";
import { downloadPdf, listMine } from "../controllers/proceedings.controller.js";
import { protectTeacher, requirePasswordChanged } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protectTeacher, requirePasswordChanged);

router.get("/", listMine);
router.get("/:id/pdf", downloadPdf);
router.post("/:id/bill", createBill);

export default router;
