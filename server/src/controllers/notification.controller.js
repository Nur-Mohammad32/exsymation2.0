import mongoose from "mongoose";

import Notification from "../models/notification.model.js";
import { httpError, objectId } from "../services/committeeEligibility.js";

// GET /api/notifications — the signed-in teacher's own, newest first.
async function listNotifications(req, res, next) {
  try {
    const tid = new mongoose.Types.ObjectId(req.user.sub);
    const rows = await Notification.find({ "to.teacher": tid })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    // Never reveal who else received it.
    const data = rows.map((row) => ({
      _id: row._id,
      title: row.title,
      body: row.body,
      link: row.link || null,
      createdAt: row.createdAt,
      read: Boolean(row.to.find((entry) => String(entry.teacher) === String(tid))?.readAt),
    }));
    return res.json({ data, unread: data.filter((row) => !row.read).length });
  } catch (err) {
    return next(err);
  }
}

// PATCH /api/notifications/:id/read
async function markRead(req, res, next) {
  try {
    const result = await Notification.updateOne(
      { _id: objectId(req.params.id, "Invalid id"), "to.teacher": req.user.sub },
      { $set: { "to.$.readAt": new Date() } }
    );
    if (result.matchedCount === 0) throw httpError("Notification not found", 404);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

export { listNotifications, markRead };
