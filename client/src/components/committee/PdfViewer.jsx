import { useEffect, useState } from "react";

import api from "../../api/client.js";
import { ErrorBanner, Loading, primaryButtonClass } from "../ui/index.jsx";

// The PDF needs the access token, so it is fetched here instead of linked to.
// `revision` makes the preview reload after an edit.
export default function PdfViewer({ path, revision, filename }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    setUrl("");
    setError("");
    api
      .get(path, { responseType: "blob" })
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
  }, [path, revision]);

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!url) return <Loading>Preparing the PDF…</Loading>;
  return (
    <div>
      <iframe title="PDF preview" src={url} className="mb-3 h-[70vh] w-full rounded-md border border-line bg-white" />
      <a href={url} download={filename} className={primaryButtonClass}>
        Download PDF
      </a>
    </div>
  );
}
