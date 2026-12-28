import { useState } from "react";
import { Link } from "react-router-dom";

import api from "../api/client.js";
import PdfViewer from "./committee/PdfViewer.jsx";
import {
  EmptyNote,
  ErrorBanner,
  Warning,
  ghostButtonClass,
  linkClass,
  primaryButtonClass,
  serverError,
} from "./ui/index.jsx";

const money = (value) =>
  value === null ? "Not set" : value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// The signed-in teacher's bill for one document.
export default function BillPanel({ doc, onChanged }) {
  const { bill } = doc;
  const [busy, setBusy] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/proceedings/${doc._id}/bill`);
      await onChanged();
      setShowPdf(true);
    } catch (err) {
      setError(serverError(err, "Could not generate the bill"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ErrorBanner>{error}</ErrorBanner>
      {doc.replaced && (
        <EmptyNote>A corrected version has replaced this document, so no new bill can be made from it.</EmptyNote>
      )}
      {bill && (
        <>
          {!bill.complete && (
            <Warning>
              Some rates or quantities are not set yet, so those amounts and the total are left blank on the form.
            </Warning>
          )}
          {!(bill.header.nameBangla && bill.header.designation) && (
            <p className="mb-3 text-sm text-muted">
              Your Bangla name or designation is missing on the form. Add it in your{" "}
              <Link to="/profile" className={linkClass}>
                Personal profile
              </Link>
              , then generate the bill again.
            </p>
          )}
          <div className="mb-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-sunken text-muted">
                  {["Responsibility", "Quantity", "Rate (BDT)", "Amount"].map((title, i) => (
                    <th key={title} className={`px-3 py-3 font-semibold ${i > 0 ? "text-right" : ""}`}>
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bill.items.map((item, index) => (
                  <tr key={index} className="border-b border-line">
                    <td className="px-3 py-2">
                      {item.label}
                      {item.detail && <span className="block text-xs text-muted">{item.detail}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {item.quantity ?? "Not set"}
                      <span className="block text-xs text-muted">{item.unit}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">{money(item.rate)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">{money(item.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-sunken font-bold">
                  <td className="px-3 py-3" colSpan={3}>
                    Total
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    {bill.complete ? money(bill.total) : "Incomplete"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {!doc.replaced && (
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className={bill ? ghostButtonClass : primaryButtonClass}
          >
            {busy ? "Generating…" : bill ? "Generate bill again" : "Generate bill"}
          </button>
        )}
        {bill && (
          <button type="button" onClick={() => setShowPdf(!showPdf)} className={ghostButtonClass}>
            {showPdf ? "Close bill PDF" : "View bill PDF"}
          </button>
        )}
      </div>
      {bill && showPdf && (
        <div className="mt-4">
          <PdfViewer
            path={`/api/remunerations/${bill._id}/pdf`}
            revision={bill.updatedAt}
            filename={`bill-batch-${doc.batch}-semester-${doc.semester}.pdf`}
          />
        </div>
      )}
    </div>
  );
}
