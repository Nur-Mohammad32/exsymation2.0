import { useState } from "react";

import PdfViewer from "./committee/PdfViewer.jsx";
import { ghostButtonClass } from "./ui/index.jsx";

const COPIES = { invigilator: "Invigilator Copy", student: "Student Copy" };
const KINDS = { theory: "Theory", lab: "Lab" };

// PDF copies of published routines. Each row is one semester: { session, batch, semester, kind }.
export default function RoutineCopies({ rows, copies }) {
  const [open, setOpen] = useState("");

  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
      {rows.map(({ session, batch, semester, kind }) => {
        const base = `/api/routines/${session}/${semester}/${kind}`;
        const shown = copies.find((copy) => open === `${base}/${copy}`);
        return (
          <li key={base} className="px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold">
                {KINDS[kind]} routine · Batch {batch}, Semester {semester}
              </p>
              <div className="flex flex-wrap gap-2">
                {copies.map((copy) => (
                  <button
                    key={copy}
                    type="button"
                    aria-expanded={shown === copy}
                    onClick={() => setOpen(shown === copy ? "" : `${base}/${copy}`)}
                    className={ghostButtonClass}
                  >
                    {shown === copy ? `Close ${COPIES[copy]}` : COPIES[copy]}
                  </button>
                ))}
              </div>
            </div>
            {shown && (
              <div className="mt-4">
                <PdfViewer
                  path={`${base}/${shown}`}
                  filename={`${kind}-routine-batch-${batch}-semester-${semester}-${shown}.pdf`}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
