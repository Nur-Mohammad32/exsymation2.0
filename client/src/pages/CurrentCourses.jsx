import useMine from "../components/useMine.js";
import DataTable from "../components/ui/Table.jsx";
import { EmptyNote, ErrorBanner, Loading, PageIntro, Section } from "../components/ui/index.jsx";
import { academicLevel } from "../components/chairman/semesterTerms.js";

const COLUMNS = [
  {
    key: "code",
    title: "Course",
    render: (row) => <span className="font-semibold">{row.course_code}</span>,
    sort: (row) => row.course_code,
  },
  { key: "name", title: "Title", render: (row) => row.course_name, sort: (row) => row.course_name },
  { key: "type", title: "Type", render: (row) => row.course_type || "—", sort: (row) => row.course_type },
  { key: "credit", title: "Credit", render: (row) => row.course_credit ?? "—", sort: (row) => row.course_credit },
  { key: "semester", title: "Semester", render: (row) => row.semester, sort: (row) => row.semester },
];

export default function CurrentCourses() {
  const { data, error, loading } = useMine("/api/me/profile/courses", "Could not load your courses");

  return (
    <div>
      <PageIntro>The courses you teach now. The admin assigns them, and you are also their First Examiner.</PageIntro>
      <ErrorBanner>{error}</ErrorBanner>
      {loading && <Loading>Loading your courses…</Loading>}
      {data?.count === 0 && (
        <EmptyNote>No course is assigned to you right now. Earlier ones are under Teaching history.</EmptyNote>
      )}
      {data?.sessions.map((row) => (
        <Section key={row.id} title={`Session ${row.session} – Batch ${row.batch}`} count={row.courses.length}>
          <p className="mb-3 text-sm text-muted">
            {academicLevel(row.courses[0].semester)} · {row.totalCredits} credits in total
          </p>
          <DataTable
            label={`Courses of batch ${row.batch}`}
            columns={COLUMNS}
            rows={row.courses}
            rowKey={(course) => `${course.course_code}-${course.semester}`}
          />
        </Section>
      ))}
    </div>
  );
}
