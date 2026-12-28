import { Link, useOutletContext } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import {
  Badge,
  Card,
  DetailRow,
  EmptyNote,
  ErrorBanner,
  Loading,
  PageIntro,
  Section,
  formatDate,
  linkClass,
  statusTone,
} from "../components/ui/index.jsx";
import { academicLevel, termLabel } from "../components/chairman/semesterTerms.js";

const SLOTS = [
  ["chairman", "Exam Committee Chairman"],
  ["member1", "Internal member"],
  ["member2", "Internal member"],
  ["tabulator1", "Tabulator"],
  ["tabulator2", "Tabulator"],
];
// What each role does in this system.
const WORK = {
  "Exam Committee Chairman":
    "Assign the Second and Third Examiners and the tabulators, manage the exam routine, and send the কার্যবিবরণী.",
  "Internal member": "Follow the examiner assignments and the exam routine of this committee.",
  Tabulator: "Tabulate the results of both semesters.",
  "Former chairman": "Your earlier work stays here for reference.",
};

const order = (a, b) =>
  String(b.session?.session).localeCompare(String(a.session?.session)) ||
  String(b.session?.batch).localeCompare(String(a.session?.batch), undefined, { numeric: true }) ||
  b.semester - a.semester;

function Committee({ row, myId, updates }) {
  const role = SLOTS.find(([slot]) => row[slot]?._id === myId)?.[1] || "Former chairman";
  const people = SLOTS.filter(([slot]) => row[slot]);

  return (
    <Card className="py-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="font-bold">
          <Link to={`/committees/${row._id}`} className={linkClass}>
            Session {row.session?.session} – Batch {row.session?.batch}
          </Link>
        </h3>
        <Badge tone={statusTone(row.status)}>{row.status}</Badge>
      </div>
      <p className="font-semibold">{role}</p>
      <p className="mb-3 text-sm text-muted">{WORK[role]}</p>
      <DetailRow label="Examination" value={`${academicLevel(row.semester)}, ${termLabel(row.semester)}`} />
      <DetailRow label="Duration" value={`${formatDate(row.start)} – ${formatDate(row.end)}`} />
      {people.map(([slot, label]) => (
        <DetailRow
          key={slot}
          label={label}
          value={row[slot]._id === myId ? `${row[slot].name} (you)` : row[slot].name}
        />
      ))}
      {updates.length > 0 && (
        <>
          <h4 className="mb-1 mt-4 text-sm font-bold">Latest updates</h4>
          <ul className="space-y-2 text-sm">
            {updates.slice(0, 3).map((update) => (
              <li key={update._id}>
                {update.body} <span className="whitespace-nowrap text-muted">{formatDate(update.createdAt)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Group({ title, rows, empty, ...rest }) {
  return (
    <Section title={title} count={rows.length}>
      {rows.length === 0 ? (
        <EmptyNote>{empty}</EmptyNote>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {[...rows].sort(order).map((row) => (
            <Committee
              key={row._id}
              row={row}
              myId={rest.myId}
              updates={rest.updates.filter((update) => update.link === `/committees/${row._id}`)}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

export default function CommitteeList() {
  const { user } = useAuth();
  const { committees, committeeError, allNotifications } = useOutletContext();
  if (committees === null) return <Loading>Loading your committees…</Loading>;
  const isActive = (row) => row.status === "active";
  const shared = { myId: user.id, updates: allNotifications };
  const closed = committees.filter((row) => !isActive(row));

  return (
    <div>
      <PageIntro>Every exam committee you are on, your role in it and what changed.</PageIntro>
      <ErrorBanner>{committeeError}</ErrorBanner>
      {!committeeError && (
        <Group
          title="Active committees"
          rows={committees.filter(isActive)}
          empty="You are not on an active exam committee."
          {...shared}
        />
      )}
      {closed.length > 0 && <Group title="Closed committees" rows={closed} {...shared} />}
    </div>
  );
}
