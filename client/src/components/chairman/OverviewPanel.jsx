import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api from "../../api/client.js";
import StatCard from "../StatCard.jsx";
import { EmptyNote, ErrorBanner, Loading, Section, formatDate, linkClass, serverError } from "../ui/index.jsx";
import { termLabel } from "./semesterTerms.js";

const listClass = "divide-y divide-line rounded-lg border border-line bg-surface";

const ViewAll = ({ to, what }) => (
  <Link to={to} className={`${linkClass} text-sm`}>
    View all {what}
  </Link>
);

export default function OverviewPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [teachersRes, batchesRes, committeesRes] = await Promise.all([
          api.get("/api/chairman/teachers"),
          api.get("/api/chairman/batches"),
          api.get("/api/committees", { params: { status: "active" } }),
        ]);
        if (cancelled) return;
        setData({
          teachers: teachersRes.data?.teachers || [],
          batches: batchesRes.data?.batches || [],
          committees: committeesRes.data?.data || [],
        });
      } catch (err) {
        if (!cancelled) setError(serverError(err, "Failed to load chairman overview"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!data) return <Loading>Loading overview…</Loading>;

  const activeTeachers = data.teachers.filter((row) => row.status === "active").length;
  const activeBatches = data.batches.filter((row) => row.status === "active").length;
  const activeCommittees = data.committees.filter((row) => row.status === "active");
  const runningBatches = data.batches.filter((row) => row.status === "active").slice(0, 5);

  return (
    <div>
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <StatCard
          to="/chairman/teachers"
          icon="users"
          label="Active teachers"
          value={activeTeachers}
          hint={`${data.teachers.length} in total`}
        />
        <StatCard
          to="/chairman/batches"
          icon="layers"
          label="Active batches"
          value={activeBatches}
          hint={`${data.batches.length} in total`}
        />
        <StatCard
          to="/chairman/committees"
          icon="badge"
          label="Active committees"
          value={activeCommittees.length}
          hint="Create or edit committees"
        />
      </div>

      <div className="grid items-start gap-x-6 lg:grid-cols-2">
        <Section title="Active committees" action={<ViewAll to="/chairman/committees" what="committees" />}>
          {activeCommittees.length === 0 ? (
            <EmptyNote>No active committees right now.</EmptyNote>
          ) : (
            <ul className={listClass}>
              {activeCommittees.slice(0, 5).map((committee) => (
                <li key={committee._id} className="px-4 py-3 text-sm">
                  <p className="font-semibold">
                    {committee.session?.session || "Session"} · {committee.session?.batch || "Batch"} ·{" "}
                    {termLabel(committee.semester)}
                  </p>
                  <p>Chairman: {committee.chairman?.name || "—"}</p>
                  <p className="text-muted">
                    {formatDate(committee.start)} – {formatDate(committee.end)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Running batches" action={<ViewAll to="/chairman/batches" what="batches" />}>
          {runningBatches.length === 0 ? (
            <EmptyNote>No running batches.</EmptyNote>
          ) : (
            <ul className={listClass}>
              {runningBatches.map((batch) => (
                <li key={batch.id} className="px-4 py-3 text-sm">
                  <p className="font-semibold">
                    {batch.session} · {batch.batch}
                  </p>
                  <p className="text-muted">
                    Semester {batch.current_semester} · {batch.student_number} students
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
