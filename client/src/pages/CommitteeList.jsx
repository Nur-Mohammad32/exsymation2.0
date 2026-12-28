import { Link, useOutletContext } from "react-router-dom";

import Notifications from "../components/Notifications.jsx";
import {
  Badge,
  EmptyNote,
  ErrorBanner,
  Section,
  statusTone,
} from "../components/chairman/ui.jsx";
import { academicLevel, termLabel } from "../components/chairman/semesterTerms.js";

const order = (a, b) =>
  String(b.session?.session).localeCompare(String(a.session?.session)) ||
  String(b.session?.batch).localeCompare(String(a.session?.batch), undefined, { numeric: true }) ||
  b.semester - a.semester;

function Group({ title, rows }) {
  if (rows.length === 0) return null;
  return (
    <Section title={title} count={rows.length}>
      <div className="grid gap-3 md:grid-cols-2">
        {[...rows].sort(order).map((row) => (
          <Link
            key={row._id}
            to={`/committees/${row._id}`}
            className="rounded-2xl border border-[#45454e] bg-[#2e2e35] px-5 py-4 hover:border-[#8f8f9a]"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-lg font-bold">
                Session {row.session?.session} – Batch {row.session?.batch}
              </span>
              <Badge tone={statusTone(row.status)}>{row.status}</Badge>
            </span>
            <span className="mt-1 block text-sm text-[#b9b9c2]">
              {academicLevel(row.semester)}, {termLabel(row.semester)}
            </span>
          </Link>
        ))}
      </div>
    </Section>
  );
}

export default function CommitteeList() {
  const { committees, committeeError, notifications, dismiss } = useOutletContext();
  if (committees === null) return <EmptyNote>Loading your committees…</EmptyNote>;
  const manages = (row) => row.permissions.isCommitteeChairman;

  return (
    <div>
      <Notifications rows={notifications} onDismiss={dismiss} />
      <ErrorBanner>{committeeError}</ErrorBanner>
      {committees.length === 0 && !committeeError && (
        <EmptyNote>You are not on any exam committee.</EmptyNote>
      )}
      <Group title="Committees you manage" rows={committees.filter(manages)} />
      <Group title="Committees you can view" rows={committees.filter((row) => !manages(row))} />
    </div>
  );
}
