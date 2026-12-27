import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api from "../api/client.js";
import PdfViewer from "../components/committee/PdfViewer.jsx";
import { Card, EmptyNote, ErrorBanner, formatDate, ghostButtonClass, serverError } from "../components/chairman/ui.jsx";
import { academicLevel } from "../components/chairman/semesterTerms.js";

export default function Documents() {
  const [rows, setRows] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/proceedings")
      .then(({ data }) => setRows(data.data))
      .catch((err) => setError(serverError(err, "Could not load your documents")));
  }, []);

  return (
    <main className="min-h-screen bg-[#232329] px-6 py-8 text-[#f2f2f4]">
      <div className="mx-auto max-w-4xl">
        <Link to="/teacher" className="text-sm underline">
          Teacher dashboard
        </Link>
        <h1 className="mb-6 mt-3 text-2xl font-bold">Published documents</h1>
        <ErrorBanner>{error}</ErrorBanner>
        {!rows && !error && <EmptyNote>Loading…</EmptyNote>}
        {rows?.length === 0 && (
          <EmptyNote>Nothing yet. A কার্যবিবরণী appears here when an examination you worked on is published.</EmptyNote>
        )}
        {rows?.map((row) => (
          <Card key={row._id} className="mb-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">কার্যবিবরণী · Batch {row.batch}</p>
                <p className="text-sm text-[#b9b9c2]">
                  {academicLevel(row.semester)}, Semester {row.semester} · Version {row.version} · {formatDate(row.publishedAt)}
                </p>
              </div>
              <button type="button" onClick={() => setOpenId(openId === row._id ? null : row._id)} className={ghostButtonClass}>
                {openId === row._id ? "Close" : "View PDF"}
              </button>
            </div>
            {openId === row._id && (
              <div className="mt-4">
                <PdfViewer id={row._id} filename={`proceedings-batch-${row.batch}-semester-${row.semester}-v${row.version}.pdf`} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </main>
  );
}
