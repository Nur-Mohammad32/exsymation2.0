import { useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  Card,
  DetailRow,
  ErrorBanner,
  Modal,
  Section,
  formatDate,
  ghostButtonClass,
  primaryButtonClass,
  serverError,
  statusTone,
} from "../chairman/ui.jsx";
import { academicLevel, termLabel } from "../chairman/semesterTerms.js";

const CLOSING = {
  completed: {
    label: "Mark as completed",
    note: "Use this when the examination and result work is finished. You will no longer be able to edit it.",
  },
  inactive: {
    label: "Mark as inactive",
    note: "The committee is closed for good on your side. Its records stay available to all members.",
  },
};
const NEXT = { active: ["completed", "inactive"], completed: ["inactive"], inactive: [] };

export default function CommitteeOverview({ committee, onChanged }) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { isCommitteeChairman } = committee.permissions;

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await api.patch(`/api/committees/${committee._id}/status`, { status: pending });
      setPending(null);
      await onChanged();
    } catch (err) {
      setError(serverError(err, "Could not change the committee status"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <Section
          title="Committee"
          action={<Badge tone={statusTone(committee.status)}>{committee.status}</Badge>}
        >
          <DetailRow label="Batch" value={committee.session?.batch} />
          <DetailRow label="Admission session" value={committee.session?.session} />
          <DetailRow label="Academic level" value={academicLevel(committee.semester)} />
          <DetailRow label="Semesters" value={termLabel(committee.semester)} />
          <DetailRow
            label="Duration"
            value={`${formatDate(committee.start)} – ${formatDate(committee.end)}`}
          />
        </Section>
        {isCommitteeChairman && NEXT[committee.status].length > 0 && (
          <div className="flex flex-wrap gap-2">
            {NEXT[committee.status].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setError("");
                  setPending(status);
                }}
                className={ghostButtonClass}
              >
                {CLOSING[status].label}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <Section title="Members">
          <DetailRow label="Exam Committee Chairman" value={committee.chairman?.name} />
          <DetailRow label="Internal member" value={committee.member1?.name} />
          <DetailRow label="Internal member" value={committee.member2?.name} />
          <DetailRow
            label="External member"
            value={
              committee.external
                ? [committee.external.name, committee.external.institution].filter(Boolean).join(", ")
                : "Not recorded"
            }
          />
        </Section>
        <Section title="Tabulators">
          <DetailRow label="Tabulator 1" value={committee.tabulator1?.name || "Not assigned"} />
          <DetailRow label="Tabulator 2" value={committee.tabulator2?.name || "Not assigned"} />
        </Section>
      </Card>

      {pending && (
        <Modal title={`${CLOSING[pending].label}?`} onClose={() => setPending(null)}>
          <p className="mb-5 text-[15px] text-[#b9b9c2]">{CLOSING[pending].note}</p>
          <ErrorBanner>{error}</ErrorBanner>
          <div className="flex gap-3">
            <button type="button" onClick={() => setPending(null)} className={ghostButtonClass}>
              Cancel
            </button>
            <button type="button" onClick={confirm} disabled={busy} className={primaryButtonClass}>
              {busy ? "Saving…" : "Confirm"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
