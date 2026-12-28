import useMine from "../components/useMine.js";
import DataTable from "../components/ui/Table.jsx";
import { ErrorBanner, Loading, PageIntro } from "../components/ui/index.jsx";
import { academicLevel } from "../components/chairman/semesterTerms.js";

const COLUMNS = [
  {
    key: "course",
    title: "Course",
    render: (row) => (
      <>
        <span className="block font-semibold">{row.course.course_code}</span>
        <span className="text-muted">{row.course.course_name}</span>
      </>
    ),
    sort: (row) => row.course.course_code,
  },
  {
    key: "type",
    title: "Type and credit",
    render: (row) => [row.course.course_type, row.course.course_credit].filter(Boolean).join(" · ") || "—",
  },
  {
    key: "session",
    title: "Academic session",
    render: (row) => row.session.session,
    sort: (row) => row.session.session,
  },
  { key: "batch", title: "Batch", render: (row) => row.session.batch, sort: (row) => row.session.batch },
  {
    key: "semester",
    title: "Semester",
    render: (row) => `${row.semester} (${academicLevel(row.semester)})`,
    sort: (row) => row.semester,
  },
  { key: "role", title: "Your role", render: (row) => row.role, sort: (row) => row.role },
];
const searchText = (row) =>
  [
    row.course.course_code,
    row.course.course_name,
    row.session.session,
    `batch ${row.session.batch}`,
    `semester ${row.semester}`,
    row.role,
  ].join(" ");

export default function TeachingHistory() {
  const { data, error, loading } = useMine("/api/me/profile/history", "Could not load your teaching history");

  return (
    <div>
      <PageIntro>Courses you taught or examined earlier, the newest academic session first.</PageIntro>
      <ErrorBanner>{error}</ErrorBanner>
      {loading && <Loading>Loading your teaching history…</Loading>}
      {data && (
        <DataTable
          label="Teaching history"
          columns={COLUMNS}
          rows={data.data}
          rowKey={(row) => row.id}
          searchText={data.data.length > 0 ? searchText : undefined}
          searchLabel="Search course, batch or session"
          empty="Nothing yet. A course moves here when its batch leaves the semester or its examination is completed."
        />
      )}
    </div>
  );
}
