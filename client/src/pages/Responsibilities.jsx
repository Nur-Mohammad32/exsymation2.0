import { useOutletContext } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import { RecentNotifications } from "../components/Notifications.jsx";
import RoutineCopies from "../components/RoutineCopies.jsx";
import useMine from "../components/useMine.js";
import { EmptyNote, ErrorBanner, Loading, Section, formatDate } from "../components/ui/index.jsx";
import { termLabel } from "../components/chairman/semesterTerms.js";

const courseTitle = (course) => [course?.course_code, course?.course_name].filter(Boolean).join(" · ");

function Duties({ title, rows, empty }) {
  return (
    <Section title={title} count={rows.length}>
      {rows.length === 0 ? (
        <EmptyNote>{empty}</EmptyNote>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {rows.map((row) => (
            <li key={row.id} className="px-4 py-3 text-sm">
              <p className="font-semibold">{row.title}</p>
              <p className="text-muted">{row.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export default function Responsibilities() {
  const { user } = useAuth();
  const { notifications, dismiss } = useOutletContext();
  const { data, error, loading } = useMine("/api/me/profile/duties", "Could not load your responsibilities");

  const today = new Date().setHours(0, 0, 0, 0);
  const upcoming = (data?.invigilation || []).filter((row) => new Date(row.date) >= today);

  // One routine per semester and kind the teacher still has duties in.
  const routines = new Map(
    upcoming
      .filter((row) => row.kind)
      .map(({ session, semester, kind }) => [
        `${session.id}-${semester}-${kind}`,
        { session: session.id, batch: session.batch, semester, kind },
      ]),
  );

  return (
    <div>
      <p className="mb-6 text-[15px] text-muted">
        Welcome, <strong className="text-ink">{user?.name || "Teacher"}</strong>. These are your current duties.
      </p>
      <RecentNotifications rows={notifications} onDismiss={dismiss} />
      <ErrorBanner>{error}</ErrorBanner>
      {loading && <Loading>Loading your responsibilities…</Loading>}
      {data && (
        <>
          {data.otherResponsibilities.length > 0 && (
            <Duties
              title="Department"
              rows={data.otherResponsibilities.map((row) => ({
                id: row.type,
                title: row.label,
                detail: row.since ? `Since ${formatDate(row.since)}` : "Active now",
              }))}
            />
          )}
          <Duties
            title="Upcoming invigilation"
            empty="No upcoming invigilation duties."
            rows={upcoming.map((row) => ({
              id: row.id,
              title: courseTitle(row.course),
              detail: `${[formatDate(row.date), row.time].filter(Boolean).join(", ")} · Batch ${row.session.batch}, Semester ${row.semester}`,
            }))}
          />
          {routines.size > 0 && (
            <Section title="My exam routine" count={routines.size}>
              <p className="mb-3 text-sm text-muted">
                The full routine of each exam you invigilate. It always shows the latest changes.
              </p>
              <RoutineCopies rows={[...routines.values()]} copies={["invigilator"]} />
            </Section>
          )}
          <Duties
            title="Examiner"
            empty="You are not an examiner of any course right now."
            rows={data.examinerRoles.map((row) => ({
              id: row.id,
              title: courseTitle(row.course),
              detail: [
                `${row.role} · Batch ${row.session.batch}, Semester ${row.semester}`,
                row.role === "Third examiner" && row.studentCount ? `${row.studentCount} scripts` : null,
              ]
                .filter(Boolean)
                .join(" · "),
            }))}
          />
          <Duties
            title="Exam committee"
            empty="You are not on an active exam committee."
            rows={data.committeeMemberships.map((row) => ({
              id: row.id,
              title: `Session ${row.session} – Batch ${row.batch}`,
              detail: `${row.role} · ${termLabel(row.semester)}`,
            }))}
          />
        </>
      )}
    </div>
  );
}
