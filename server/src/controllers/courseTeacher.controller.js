import mongoose from "mongoose";

import { listCourseTeachers, saveCourseTeachers } from "../services/examAssignment.service.js";
import { writeAudit } from "../utils/audit.js";

// GET /api/admin/course-teachers?batch=<id>&semester=<1-10> — admin only.
async function getCourseTeachers(req, res, next) {
  try {
    const { batch, semester } = req.query;
    return res.json({ data: await listCourseTeachers(batch, Number(semester)) });
  } catch (err) {
    return next(err);
  }
}

// PUT /api/admin/course-teachers/:courseId — admin only. These teachers are the First Examiners.
async function putCourseTeachers(req, res, next) {
  try {
    const { batch, semester, teachers } = req.body;
    const doc = await saveCourseTeachers(batch, semester, req.params.courseId, teachers);
    await writeAudit({
      actor: new mongoose.Types.ObjectId(req.user.sub),
      actorType: "admin",
      action: "course-teachers.save",
      entity: "CourseAssignment",
      entityId: doc._id,
      meta: { batch, semester, course: req.params.courseId, teachers },
    });
    return res.json({ data: await listCourseTeachers(batch, semester) });
  } catch (err) {
    return next(err);
  }
}

export { getCourseTeachers, putCourseTeachers };
