import mongoose from "mongoose";

import * as rates from "../services/paymentRate.service.js";
import { writeAudit } from "../utils/audit.js";

// GET /api/admin/payment-rates — admin only.
async function getRates(req, res, next) {
  try {
    return res.json({ data: await rates.getRates() });
  } catch (err) {
    return next(err);
  }
}

// PUT /api/admin/payment-rates — admin only.
async function putRates(req, res, next) {
  try {
    const data = await rates.saveRates(req.body.rates);
    await writeAudit({
      actor: new mongoose.Types.ObjectId(req.user.sub),
      actorType: "admin",
      action: "rates.save",
      entity: "PaymentRate",
      meta: req.body,
    });
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
}

export { getRates, putRates };
