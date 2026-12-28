import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api from "../../api/client.js";
import StatCard from "../StatCard.jsx";
import { ErrorBanner, Icon, Loading, Section, Warning, linkClass, serverError } from "../ui/index.jsx";

const TASKS = [
  { to: "/admin/teachers", icon: "users", label: "Create a teacher profile", note: "Give a new teacher an account." },
  { to: "/admin/batches", icon: "layers", label: "Create a batch", note: "Add a new session of students." },
  { to: "/admin/courses", icon: "book", label: "Set the courses of a semester", note: "Add or remove courses." },
  {
    to: "/admin/course-teachers",
    icon: "clipboard",
    label: "Assign course teachers",
    note: "The course teacher becomes the First Examiner.",
  },
  { to: "/admin/rates", icon: "money", label: "Set payment rates", note: "What each examination duty pays." },
  {
    to: "/admin/chairman",
    icon: "badge",
    label: "Change the Department Chairman",
    note: "Hand the role to another teacher.",
  },
];

// The admin's first page: what exists, what is missing, and the usual tasks.
export default function OverviewPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get("/api/admin/teachers", { params: { status: "active" } }),
      api.get("/api/admin/batches"),
      api.get("/api/admin/courses"),
      api.get("/api/admin/chairmen/current"),
      api.get("/api/admin/payment-rates"),
    ])
      .then(([teachers, batches, courses, chairman, rates]) => {
        if (cancelled) return;
        const allBatches = batches.data.batches || [];
        setData({
          teachers: (teachers.data.teachers || []).length,
          batches: allBatches.filter((row) => row.status === "active").length,
          allBatches: allBatches.length,
          courses: (courses.data.courses || []).length,
          chairman: chairman.data?.data?.teacher || null,
          ratesMissing: rates.data.data.filter((row) => row.rate === null || row.rate === undefined).length,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(serverError(err, "Could not load the summary"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <ErrorBanner>{error}</ErrorBanner>
      {!data && !error && <Loading>Loading summary…</Loading>}
      {data && (
        <>
          {!data.chairman && (
            <Warning>
              No Department Chairman is set, so nobody can create exam committees.{" "}
              <Link to="/admin/chairman" className="font-semibold underline">
                Choose a chairman
              </Link>
            </Warning>
          )}
          {data.ratesMissing > 0 && (
            <Warning>
              {data.ratesMissing} payment {data.ratesMissing === 1 ? "rate is" : "rates are"} not set, so some bills are
              incomplete.{" "}
              <Link to="/admin/rates" className="font-semibold underline">
                Set payment rates
              </Link>
            </Warning>
          )}
          <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard to="/admin/teachers" icon="users" label="Active teachers" value={data.teachers} />
            <StatCard
              to="/admin/batches"
              icon="layers"
              label="Active batches"
              value={data.batches}
              hint={`${data.allBatches} in total`}
            />
            <StatCard to="/admin/courses" icon="book" label="Courses" value={data.courses} />
            <StatCard
              to="/admin/chairman"
              icon="badge"
              label="Department Chairman"
              value={<span className="text-base">{data.chairman?.name || "Not set"}</span>}
            />
          </div>
        </>
      )}
      <Section title="Common tasks">
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {TASKS.map((task) => (
            <li key={task.to} className="flex items-center gap-3 px-4 py-3">
              <Icon name={task.icon} className="h-5 w-5 text-muted" />
              <span className="min-w-0">
                <Link to={task.to} className={`${linkClass} text-[15px]`}>
                  {task.label}
                </Link>
                <span className="block text-sm text-muted">{task.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
