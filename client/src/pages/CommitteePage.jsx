import { useOutletContext } from "react-router-dom";

import { EmptyNote, ErrorBanner, inputClass } from "../components/chairman/ui.jsx";
import { termLabel } from "../components/chairman/semesterTerms.js";

// One page of the exam committee area. `Panel` decides what is shown for the chosen committee.
export default function CommitteePage({ Panel, ...props }) {
  const { committees, committeeId, setCommitteeId, committeeError, loadCommittees } = useOutletContext();
  const committee = committees?.find((row) => row._id === committeeId) || null;

  if (committees === null) return <EmptyNote>Loading your committees…</EmptyNote>;
  return (
    <>
      <ErrorBanner>{committeeError}</ErrorBanner>
      {!committee && <EmptyNote>You are not on any exam committee.</EmptyNote>}
      {committee && (
        <>
          {committees.length > 1 && (
            <select
              aria-label="Exam committee"
              value={committeeId}
              onChange={(event) => setCommitteeId(event.target.value)}
              className={`${inputClass} mb-6`}
            >
              {committees.map((row) => (
                <option key={row._id} value={row._id}>
                  {row.session?.batch} · {termLabel(row.semester)} · {row.status}
                </option>
              ))}
            </select>
          )}
          {!committee.permissions.canManageExam && (
            <p className="mb-6 text-sm text-[#b9b9c2]">
              {committee.status === "active"
                ? "You can view this committee. Only its chairman can make changes."
                : "This committee is closed. Its records are read-only."}
            </p>
          )}
          <Panel key={committee._id} {...props} committee={committee} onChanged={loadCommittees} />
        </>
      )}
    </>
  );
}
