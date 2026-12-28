import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { RecentNotifications } from "../components/Notifications.jsx";
import { EmptyNote, ErrorBanner, Loading, Section, formatDate, serverError } from "../components/ui/index.jsx";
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
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // The API answers for the signed-in teacher only. No teacher id is ever sent.
  useEffect(() => {
    let cancelled = false;
    api
      .get("/api/me/profile/duties")
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(serverError(err, "Could not load your responsibilities"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const today = new Date().setHours(0, 0, 0, 0);
  const upcoming = (data?.invigilation || []).filter((row) => new Date(row.date) >= today);

  return (
    <div>
      <p className="mb-6 text-[15px] text-muted">
        Welcome, <strong className="text-ink">{user?.name || "Teacher"}</strong>. These are your current duties.
      </p>
      <RecentNotifications rows={notifications} onDismiss={dismiss} />
      <ErrorBanner>{error}</ErrorBanner>
      {!data && !error && <Loading>Loading your responsibilities…</Loading>}
      {data && (
        <>
          <Duties
            title="Upcoming invigilation"
            empty="No upcoming invigilation duties."
            rows={upcoming.map((row) => ({
              id: row.id,
              title: courseTitle(row.course),
              detail: [formatDate(row.date), row.time].filter(Boolean).join(", "),
            }))}
          />
          <Duties
            title="Examiner"
            empty="You are not an examiner of any course right now."
            rows={data.examinerRoles.map((row) => ({
              id: row.id,
              title: courseTitle(row.course),
              detail: `${row.role} · Batch ${row.session.batch}, Semester ${row.semester}`,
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
