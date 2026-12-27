import { Link } from "react-router-dom";

import BillPanel from "../components/BillPanel.jsx";
import useDocuments from "../components/useDocuments.js";
import { Card, EmptyNote, ErrorBanner } from "../components/chairman/ui.jsx";

export default function Bills() {
  const { documents, error, reload } = useDocuments();
  // A replaced document matters here only if a bill was already made from it.
  const rows = documents?.filter((doc) => !doc.replaced || doc.bill);

  return (
    <div>
      <p className="mb-6 text-[15px] text-[#b9b9c2]">
        A bill is made from a কার্যবিবরণী that names you, at the rates set by the admin.
      </p>
      <ErrorBanner>{error}</ErrorBanner>
      {!rows && !error && <EmptyNote>Loading…</EmptyNote>}
      {rows?.length === 0 && <EmptyNote>Nothing to bill yet. No কার্যবিবরণী has been sent to you.</EmptyNote>}
      {rows?.map((doc) => (
        <Card key={doc._id} className="mb-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              Batch {doc.batch}, Semester {doc.semester} · Version {doc.version}
            </h2>
            <Link to={`/documents?open=${doc._id}`} className="text-sm underline">
              Open কার্যবিবরণী
            </Link>
          </div>
          <BillPanel doc={doc} onChanged={reload} />
        </Card>
      ))}
    </div>
  );
}
