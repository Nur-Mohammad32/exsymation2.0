import { useEffect, useState } from "react";

import api from "../../api/client.js";
import { EmptyNote, ErrorBanner, inputClass, primaryButtonClass, serverError } from "./ui.jsx";

const UNIT_LABELS = { person: "per person", course: "per course", student: "per student", exam: "per exam" };

const toRows = (data) => data.map((row) => ({ ...row, rate: row.rate ?? "" }));

export default function RatesPanel() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/api/remunerations/rates")
      .then(({ data }) => {
        if (!cancelled) setRows(toRows(data.data));
      })
      .catch((err) => {
        if (!cancelled) setError(serverError(err, "Could not load the rates"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (duty, field) => (event) => {
    setNotice("");
    setRows(rows.map((row) => (row.duty === duty ? { ...row, [field]: event.target.value } : row)));
  };

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.put("/api/remunerations/rates", {
        rates: rows.map(({ duty, unit, rate }) => ({ duty, unit, rate: rate === "" ? null : Number(rate) })),
      });
      setRows(toRows(data.data));
      setNotice("Rates saved. They apply to documents generated from now on.");
    } catch (err) {
      setError(serverError(err, "Could not save the rates"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Payment rates</h1>
      <p className="mb-6 mt-1 text-[15px] text-[#b9b9c2]">
        Used in the কার্যবিবরণী. Leave a rate empty if it is not decided. Enter 0 if the duty is unpaid.
      </p>
      <ErrorBanner>{error}</ErrorBanner>
      {rows ? (
        <form onSubmit={submit} className="max-w-3xl">
          {rows.map((row) => (
            <div key={row.duty} className="mb-3 grid items-center gap-3 sm:grid-cols-3">
              <label htmlFor={`rate-${row.duty}`} className="font-semibold">
                {row.label}
              </label>
              <input
                id={`rate-${row.duty}`}
                type="number"
                min="0"
                step="0.01"
                placeholder="Not set"
                value={row.rate}
                onChange={set(row.duty, "rate")}
                className={inputClass}
              />
              <select aria-label={`Unit for ${row.label}`} value={row.unit} onChange={set(row.duty, "unit")} className={inputClass}>
                {row.units.map((unit) => (
                  <option key={unit} value={unit}>
                    BDT {UNIT_LABELS[unit]}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <button type="submit" disabled={busy} className={`${primaryButtonClass} mt-3`}>
            {busy ? "Saving…" : "Save rates"}
          </button>
          {notice && (
            <p role="status" className="mt-3 text-sm text-[#b7ecc6]">
              {notice}
            </p>
          )}
        </form>
      ) : (
        !error && <EmptyNote>Loading rates…</EmptyNote>
      )}
    </div>
  );
}
