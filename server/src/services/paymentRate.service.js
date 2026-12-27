import { DUTIES, UNITS } from "../config/duties.js";
import PaymentRate from "../models/paymentRate.model.js";
import { httpError } from "./committeeEligibility.js";

async function getRates() {
  const saved = new Map((await PaymentRate.find().lean()).map((row) => [row.duty, row]));
  return Object.entries(DUTIES).map(([duty, { label, units }]) => {
    const row = saved.get(duty);
    return { duty, label, units, unit: row?.unit || units[0], rate: row?.rate ?? null };
  });
}

async function saveRates(rates) {
  const wrong = rates.find((row) => !DUTIES[row.duty].units.includes(row.unit));
  if (wrong) throw httpError(`${DUTIES[wrong.duty].label} cannot be paid ${UNITS[wrong.unit]}`);
  await PaymentRate.bulkWrite(
    rates.map(({ duty, unit, rate }) => ({
      updateOne: { filter: { duty }, update: { $set: { unit, rate } }, upsert: true },
    }))
  );
  return getRates();
}

export { getRates, saveRates };
