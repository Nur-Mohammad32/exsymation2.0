import { Link, useOutletContext } from "react-router-dom";

import { RecentNotifications } from "../components/Notifications.jsx";
import { Badge, EmptyNote, ErrorBanner, Icon, Loading, Section, statusTone } from "../components/ui/index.jsx";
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
            className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-4 transition-colors hover:border-accent-ink"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Session {row.session?.session} – Batch {row.session?.batch}
                </span>
                <Badge tone={statusTone(row.status)}>{row.status}</Badge>
              </span>
              <span className="mt-1 block text-sm text-muted">
                {academicLevel(row.semester)}, {termLabel(row.semester)}
              </span>
            </span>
            <Icon name="right" className="h-5 w-5 text-muted" />
          </Link>
        ))}
      </div>
    </Section>
  );
}

export default function CommitteeList() {
  const { committees, committeeError, notifications, dismiss } = useOutletContext();
  if (committees === null) return <Loading>Loading your committees…</Loading>;
  const manages = (row) => row.permissions.isCommitteeChairman;

  return (
    <div>
      <RecentNotifications rows={notifications} onDismiss={dismiss} />
      <ErrorBanner>{committeeError}</ErrorBanner>
      {committees.length === 0 && !committeeError && <EmptyNote>You are not on any exam committee.</EmptyNote>}
      <Group title="Committees you manage" rows={committees.filter(manages)} />
      <Group title="Committees you can view" rows={committees.filter((row) => !manages(row))} />
    </div>
  );
}
