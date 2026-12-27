import mongoose from "mongoose";

import { DUTY_KEYS, UNIT_KEYS } from "../config/duties.js";

const paymentRateSchema = new mongoose.Schema(
  {
    duty: { type: String, enum: DUTY_KEYS, required: true, unique: true },
    unit: { type: String, enum: UNIT_KEYS, required: true },
    // null means "not set yet".
    rate: { type: Number, min: 0, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("PaymentRate", paymentRateSchema);
