import { useEffect, useState } from "react";

import api from "../../api/client.js";
import { ErrorBanner, Loading, Notice, PageIntro, inputClass, primaryButtonClass, serverError } from "../ui/index.jsx";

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
      .get("/api/admin/payment-rates")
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
      const { data } = await api.put("/api/admin/payment-rates", {
        rates: rows.map(({ duty, unit, rate }) => ({ duty, unit, rate: rate === "" ? null : Number(rate) })),
      });
      setRows(toRows(data.data));
      setNotice("Rates saved.");
    } catch (err) {
      setError(serverError(err, "Could not save the rates"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <PageIntro>
        What each examination duty pays. Leave a rate empty if it is not decided. Enter 0 if the duty is unpaid.
      </PageIntro>
      <ErrorBanner>{error}</ErrorBanner>
      {rows ? (
        <form onSubmit={submit}>
          <div className="mb-5 divide-y divide-line rounded-lg border border-line bg-surface">
            {rows.map((row) => (
              <div key={row.duty} className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[1fr_9rem_12rem] sm:gap-4">
                <label htmlFor={`rate-${row.duty}`} className="text-sm font-semibold">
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
                <select
                  aria-label={`Unit for ${row.label}`}
                  value={row.unit}
                  onChange={set(row.duty, "unit")}
                  className={inputClass}
                >
                  {row.units.map((unit) => (
                    <option key={unit} value={unit}>
                      BDT {UNIT_LABELS[unit]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <Notice>{notice}</Notice>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Saving…" : "Save rates"}
          </button>
        </form>
      ) : (
        !error && <Loading>Loading rates…</Loading>
      )}
    </div>
  );
}
