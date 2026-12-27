import { Router } from "express";

import { downloadPdf, listMine } from "../controllers/proceedings.controller.js";
import { protectTeacher, requirePasswordChanged } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protectTeacher, requirePasswordChanged);

router.get("/", listMine);
router.get("/:id/pdf", downloadPdf);

export default router;
