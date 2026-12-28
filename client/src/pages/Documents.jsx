import { useEffect } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";

import BillPanel from "../components/BillPanel.jsx";
import useDocuments from "../components/useDocuments.js";
import PdfViewer from "../components/committee/PdfViewer.jsx";
import {
  Badge,
  Card,
  EmptyNote,
  ErrorBanner,
  Loading,
  PageIntro,
  formatDate,
  ghostButtonClass,
} from "../components/ui/index.jsx";
import { academicLevel } from "../components/chairman/semesterTerms.js";

const linkOf = (id) => `/documents?open=${id}`;

export default function Documents() {
  const { documents, error, reload } = useDocuments();
  const { notifications, dismiss } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");

  // Opening a document marks its notification as read. Older ones link to the page itself.
  useEffect(() => {
    notifications
      .filter((row) => row.link === "/documents" || (openId && row.link === linkOf(openId)))
      .forEach((row) => dismiss(row._id));
  }, [openId, notifications, dismiss]);

  return (
    <div>
      <PageIntro>
        Meeting minutes that name you. Generate your bill below each one, at the rates set by the admin.
      </PageIntro>
      <ErrorBanner>{error}</ErrorBanner>
      {!documents && !error && <Loading>Loading…</Loading>}
      {documents?.length === 0 && (
        <EmptyNote>Nothing yet. A কার্যবিবরণী appears here when one that names you is sent.</EmptyNote>
      )}
      {documents?.map((doc) => {
        const open = openId === doc._id;
        const isNew = notifications.some((row) => row.link === linkOf(doc._id));
        return (
          <Card key={doc._id} className="mb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  কার্যবিবরণী · Batch {doc.batch}
                  {isNew && <Badge tone="info">New</Badge>}
                  {doc.replaced && <Badge>Replaced</Badge>}
                </p>
                <p className="text-sm text-muted">
                  {academicLevel(doc.semester)}, Semester {doc.semester} · Version {doc.version} ·{" "}
                  {formatDate(doc.publishedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParams(open ? {} : { open: doc._id })}
                className={ghostButtonClass}
              >
                {open ? "Close" : "Open"}
              </button>
            </div>
            {open && (
              <div className="mt-4">
                <PdfViewer
                  path={`/api/proceedings/${doc._id}/pdf`}
                  filename={`proceedings-batch-${doc.batch}-semester-${doc.semester}-v${doc.version}.pdf`}
                />
              </div>
            )}
            {(!doc.replaced || doc.bill) && (
              <div className="mt-4 border-t border-line pt-4">
                <BillPanel doc={doc} onChanged={reload} />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
