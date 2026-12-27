import Notification from "../models/notification.model.js";
import logger from "../utils/logger.js";

// A failed notification must not undo the action it reports.
async function notify({ from, to, title, body, link = null }) {
  const unique = [...new Set(to.map(String))];
  if (unique.length === 0) return;
  try {
    await Notification.create({
      from,
      to: unique.map((teacher) => ({ teacher })),
      title,
      body,
      link,
    });
  } catch (err) {
    logger.error({ message: "Notification failed", error: err.message, title });
  }
}

export { notify };
