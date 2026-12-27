import { useEffect, useState } from "react";

import api from "../../api/client.js";
import { EmptyNote, ErrorBanner, primaryButtonClass } from "../chairman/ui.jsx";

// The PDF needs the access token, so it is fetched here instead of linked to.
// `revision` makes the preview reload after an edit.
export default function PdfViewer({ id, revision, filename }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    setUrl("");
    setError("");
    api
      .get(`/api/proceedings/${id}/pdf`, { responseType: "blob" })
      .then(({ data }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(data);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load the PDF. Please try again.");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, revision]);

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!url) return <EmptyNote>Preparing the PDF…</EmptyNote>;
  return (
    <div>
      <iframe title="PDF preview" src={url} className="mb-3 h-[70vh] w-full rounded-xl border border-[#45454e] bg-white" />
      <a href={url} download={filename} className={`${primaryButtonClass} inline-block`}>
        Download PDF
      </a>
    </div>
  );
}
