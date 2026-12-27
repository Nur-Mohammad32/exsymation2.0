import { Router } from "express";

import { listNotifications, markRead } from "../controllers/notification.controller.js";
import { protectTeacher, requirePasswordChanged } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protectTeacher, requirePasswordChanged);

router.get("/", listNotifications);
router.patch("/:id/read", markRead);

export default router;
