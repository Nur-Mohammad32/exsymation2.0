import { useCallback, useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  Card,
  EmptyNote,
  ErrorBanner,
  Modal,
  Section,
  formatDate,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  serverError,
} from "../chairman/ui.jsx";
import PdfViewer from "./PdfViewer.jsx";

const TONES = { draft: "default", verified: "info", published: "success" };
const cellInput = "w-28 rounded-lg border border-[#55555f] bg-[#34333c] px-2 py-1.5 text-right text-sm";
const money = (value) =>
  value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toNumber = (text) => (text === "" ? null : Number(text));
const lineTotal = (line) =>
  line.quantity === "" || line.rate === ""
    ? null
    : Math.round(Number(line.quantity) * Number(line.rate) * 100) / 100;

function Editor({ doc, readOnly, onSave, onDirty }) {
  const [form, setForm] = useState({
    university: doc.university,
    department: doc.department,
    remarks: doc.remarks,
  });
  const [lines, setLines] = useState(
    doc.lines.map((line) => ({ ...line, quantity: line.quantity ?? "", rate: line.rate ?? "" }))
  );
  const [dirty, setDirty] = useState(false);
  const total = lines.reduce((sum, line) => sum + (lineTotal(line) || 0), 0);

  function change(update) {
    update();
    if (!dirty) {
      setDirty(true);
      onDirty(true);
    }
  }
  const setLine = (id, field) => (event) =>
    change(() =>
      setLines(lines.map((line) => (line._id === id ? { ...line, [field]: event.target.value } : line)))
    );
  const setField = (field) => (event) => change(() => setForm({ ...form, [field]: event.target.value }));

  function submit(event) {
    event.preventDefault();
    onSave({
      ...form,
      revision: doc.revision,
      lines: lines.map(({ _id, quantity, rate }) => ({
        _id,
        quantity: toNumber(quantity),
        rate: toNumber(rate),
      })),
    });
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={readOnly}>
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          {["university", "department"].map((field) => (
            <div key={field}>
              <label className={labelClass} htmlFor={`p-${field}`}>
                {field === "university" ? "University name" : "Department name"}
              </label>
              <input id={`p-${field}`} value={form[field]} maxLength={200} onChange={setField(field)} className={inputClass} />
            </div>
          ))}
        </div>
        <div className="mb-4 overflow-x-auto rounded-2xl border border-[#45454e]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#45454e] bg-[#2e2e35] text-[#b9b9c2]">
                {["Name", "Responsibility", "Quantity", "Rate (BDT)", "Amount"].map((title, i) => (
                  <th key={title} className={`px-3 py-3 font-semibold ${i > 1 ? "text-right" : ""}`}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const amount = lineTotal(line);
                return (
                  <tr key={line._id} className="border-b border-[#45454e] last:border-0">
                    <td className="px-3 py-2">{line.name}</td>
                    <td className="px-3 py-2">
                      {line.label}
                      {line.detail && <span className="block text-xs text-[#8f8f9a]">{line.detail}</span>}
                    </td>
                    {["quantity", "rate"].map((field) => (
                      <td key={field} className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          step={field === "rate" ? "0.01" : "any"}
                          aria-label={`${field} for ${line.name}, ${line.label} ${line.detail}`}
                          value={line[field]}
                          onChange={setLine(line._id, field)}
                          className={cellInput}
                        />
                        {field === "quantity" && <span className="block text-xs text-[#8f8f9a]">{line.unitLabel}</span>}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-3 py-2 text-right">{amount === null ? "Not set" : money(amount)}</td>
                  </tr>
                );
              })}
              <tr className="bg-[#2e2e35] font-bold">
                <td className="px-3 py-3" colSpan={4}>
                  Total
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right">{money(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <label className={labelClass} htmlFor="p-remarks">
          Remarks (optional)
        </label>
        <textarea id="p-remarks" rows={3} maxLength={3000} value={form.remarks} onChange={setField("remarks")} className={`${inputClass} mb-4`} />
        {!readOnly && (
          <button type="submit" disabled={!dirty} className={primaryButtonClass}>
            Save changes
          </button>
        )}
      </fieldset>
    </form>
  );
}

const ASK = {
  regenerate: {
    title: "Generate again from the current assignments?",
    note: "People, quantities and rates are read again. Quantities and rates you typed here will be replaced. The names at the top and the remarks stay.",
    button: "Generate again",
  },
  publish: {
    title: "Publish the কার্যবিবরণী?",
    note: "Everyone who had a duty in this examination will be notified and can download it, including all payment amounts. A published version cannot be changed. A correction becomes a new version.",
    button: "Publish document",
  },
};

export default function ProceedingsPanel({ committee }) {
  const canEdit = committee.permissions.isCommitteeChairman && committee.status !== "inactive";
  const base = `/api/committees/${committee._id}/proceedings`;
  const [data, setData] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [asking, setAsking] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(base);
      setData(res.data.data);
    } catch (err) {
      setError(serverError(err, "Could not load the document"));
    }
  }, [base]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(request, message) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await request();
      setData(res.data.data);
      setDirty(false);
      setNotice(message);
    } catch (err) {
      setError(serverError(err, "That did not work"));
    } finally {
      setAsking(null);
      setBusy(false);
    }
  }

  if (!data) return error ? <ErrorBanner>{error}</ErrorBanner> : <EmptyNote>Loading…</EmptyNote>;
  const { current, published, progress } = data;
  const generate = () => run(() => api.post(base), "Document generated. Check it below.");
  const step = (name, message) =>
    run(() => api.post(`${base}/${current._id}/${name}`, { revision: current.revision }), message);

  return (
    <div>
      <ErrorBanner>{error}</ErrorBanner>
      {notice && (
        <p role="status" className="mb-4 text-sm text-[#b7ecc6]">
          {notice}
        </p>
      )}

      {!canEdit && published.length === 0 && (
        <EmptyNote>
          {progress === "not started"
            ? "The কার্যবিবরণী has not been generated yet."
            : "The committee chairman is preparing the কার্যবিবরণী. It will appear here once published."}
        </EmptyNote>
      )}

      {canEdit && !current && (
        <Card className="mb-6">
          <p className="mb-3 text-[15px] text-[#b9b9c2]">
            {published.length > 0
              ? "The document is published. Generate a new version only if something needs correcting."
              : "Creates a draft from the examiners, tabulators and published routines of this committee. Only you can see it until you publish it."}
          </p>
          <button type="button" onClick={generate} disabled={busy} className={primaryButtonClass}>
            {busy ? "Generating…" : published.length > 0 ? "Generate new version" : "Generate কার্যবিবরণী"}
          </button>
        </Card>
      )}

      {canEdit && current && (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold">কার্যবিবরণী</h2>
            <Badge tone={TONES[current.status]}>{current.status}</Badge>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" onClick={() => setAsking("regenerate")} disabled={busy} className={ghostButtonClass}>
                Generate again
              </button>
              {current.status === "draft" ? (
                <button
                  type="button"
                  onClick={() => step("verify", "Verified. You can publish it now.")}
                  disabled={busy || dirty || current.problems.length > 0}
                  className={primaryButtonClass}
                >
                  Mark as verified
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAsking("publish")}
                  disabled={busy || dirty || current.problems.length > 0}
                  className={primaryButtonClass}
                >
                  Publish
                </button>
              )}
            </div>
          </div>

          {current.problems.length > 0 && (
            <Card className="mb-6">
              <h3 className="mb-2 font-semibold">Finish these before {current.status === "draft" ? "verifying" : "publishing"}</h3>
              <ul className="list-disc pl-5 text-sm text-[#ffd9dc]">
                {current.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </Card>
          )}
          {dirty && (
            <p className="mb-4 text-sm text-[#ffd9dc]">
              You have unsaved changes. Save them to update the PDF{current.status === "verified" && " and verify it again"}.
            </p>
          )}

          <Section title="Details and payments">
            <Editor
              key={`${current._id}-${current.revision}`}
              doc={current}
              readOnly={busy}
              onDirty={setDirty}
              onSave={(body) => run(() => api.put(`${base}/${current._id}`, body), "Saved. The preview is up to date.")}
            />
          </Section>
          <Section title="Preview">
            <PdfViewer id={current._id} revision={current.revision} filename={`proceedings-batch-${committee.session?.batch}-draft.pdf`} />
          </Section>
        </>
      )}

      {published.length > 0 && (
        <Section title="Published" count={published.length}>
          {published.map((row) => (
            <Card key={row._id} className="mb-2 flex items-center justify-between gap-3">
              <span>
                Version {row.version} · {formatDate(row.publishedAt)}
              </span>
              <button type="button" onClick={() => setViewing(row)} className={ghostButtonClass}>
                View PDF
              </button>
            </Card>
          ))}
        </Section>
      )}

      {viewing && (
        <Modal wide title={`কার্যবিবরণী, version ${viewing.version}`} onClose={() => setViewing(null)}>
          <PdfViewer id={viewing._id} filename={`proceedings-batch-${viewing.batch}-v${viewing.version}.pdf`} />
        </Modal>
      )}
      {asking && (
        <Modal title={ASK[asking].title} onClose={() => setAsking(null)}>
          <p className="mb-5 text-[15px] text-[#b9b9c2]">{ASK[asking].note}</p>
          <div className="flex gap-3">
            <button type="button" onClick={() => setAsking(null)} className={ghostButtonClass}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={asking === "publish" ? () => step("publish", "Published. Everyone involved was notified.") : generate}
              className={primaryButtonClass}
            >
              {busy ? "Working…" : ASK[asking].button}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
