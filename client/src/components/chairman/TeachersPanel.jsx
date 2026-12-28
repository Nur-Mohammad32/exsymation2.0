import { useEffect, useRef, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  Card,
  DataTable,
  DetailRow,
  Drawer,
  EmptyNote,
  ErrorBanner,
  Loading,
  PageIntro,
  SearchInput,
  Section,
  formatDate,
  ghostButtonClass,
  inputClass,
  serverError,
  statusTone,
} from "../ui/index.jsx";

function committeeRole(committee, teacherId) {
  const id = String(teacherId);
  if (String(committee.chairman) === id) return "Chairman";
  if (String(committee.member1) === id) return "Member 1";
  if (String(committee.member2) === id) return "Member 2";
  if (String(committee.tabulator1) === id) return "Tabulator 1";
  if (String(committee.tabulator2) === id) return "Tabulator 2";
  return "Member";
}

function assignmentRole(assignment, teacherId) {
  const id = String(teacherId);
  if ((assignment.firstExaminers || []).some((value) => String(value) === id)) {
    return "First examiner";
  }
  if (String(assignment.secondExaminer) === id) return "Second examiner";
  if (assignment.thirdExaminer?.teacher && String(assignment.thirdExaminer.teacher) === id) {
    return "Third examiner";
  }
  return "Examiner";
}

export default function TeachersPanel() {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const requestRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = {};
        if (status) params.status = status;
        if (query.trim()) params.q = query.trim();
        const { data } = await api.get("/api/chairman/teachers", { params });
        if (!cancelled) setTeachers(data.teachers || []);
      } catch (err) {
        if (!cancelled) setError(serverError(err, "Failed to load teachers"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, status]);

  async function openTeacher(teacher) {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setSelected(teacher);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/api/chairman/teachers/${teacher.id}`);
      if (requestRef.current === requestId) setDetail(data.data);
    } catch (err) {
      if (requestRef.current === requestId) {
        setDetailError(serverError(err, "Failed to load teacher details"));
      }
    } finally {
      if (requestRef.current === requestId) setDetailLoading(false);
    }
  }

  function closeDetail() {
    requestRef.current += 1;
    setSelected(null);
    setDetail(null);
    setDetailError("");
    setDetailLoading(false);
  }

  const columns = [
    {
      key: "name",
      title: "Teacher",
      sort: (row) => row.name,
      render: (row) => (
        <>
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {row.name}
            {row.isChairman && <Badge tone="info">Department Chairman</Badge>}
          </span>
          <span className="block break-all text-muted">{row.email}</span>
        </>
      ),
    },
    { key: "phone", title: "Phone", render: (row) => row.phone || "—" },
    {
      key: "status",
      title: "Status",
      sort: (row) => row.status,
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
    },
    {
      key: "duties",
      title: "Current duties",
      sort: (row) => row.committeeCount + row.assignmentCount + row.invigilationCount,
      render: (row) =>
        [
          [row.committeeCount, "committee", "committees"],
          [row.assignmentCount, "examiner duty", "examiner duties"],
          [row.invigilationCount, "invigilation", "invigilations"],
        ]
          .filter(([count]) => count > 0)
          .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
          .join(", ") || <span className="text-muted">No current duties</span>,
    },
    {
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => openTeacher(row)}
          aria-label={`View details of ${row.name}`}
          className={ghostButtonClass}
        >
          View details
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageIntro>Review teaching staff, current committee work, and examination duties.</PageIntro>
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput label="Search by name or email" value={query} onChange={setQuery} />
        <div className="w-full sm:w-44">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={inputClass}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      <ErrorBanner>{error}</ErrorBanner>

      {loading ? (
        <Loading>Loading teachers…</Loading>
      ) : (
        <DataTable
          label="Teachers"
          columns={columns}
          rows={teachers}
          rowKey={(row) => row.id}
          empty="No teachers match the current filters."
        />
      )}

      {selected && (
        <Drawer title={selected.name} subtitle={selected.email} onClose={closeDetail}>
          {detailLoading && <Loading>Loading teacher details…</Loading>}
          <ErrorBanner>{detailError}</ErrorBanner>
          {detail && (
            <>
              <div className="mb-5 flex flex-wrap gap-2">
                <Badge tone={statusTone(detail.teacher.status)}>{detail.teacher.status}</Badge>
                {detail.teacher.mustChangePassword && <Badge tone="info">Password change pending</Badge>}
                {detail.roles.map((role) => (
                  <Badge key={role}>{role}</Badge>
                ))}
              </div>

              <Section title="Contact">
                <DetailRow label="Email" value={detail.teacher.email} />
                <DetailRow label="Phone" value={detail.teacher.phone || "—"} />
                <DetailRow label="Joined" value={formatDate(detail.teacher.createdAt)} />
              </Section>

              {detail.chairmanTerms.length > 0 && (
                <Section title="Chairman terms" count={detail.chairmanTerms.length}>
                  <div className="flex flex-col gap-2">
                    {detail.chairmanTerms.map((term) => (
                      <Card key={term.id} className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">
                            {formatDate(term.startDate)} – {term.endDate ? formatDate(term.endDate) : "present"}
                          </p>
                        </div>
                        <Badge tone={statusTone(term.status)}>{term.status}</Badge>
                      </Card>
                    ))}
                  </div>
                </Section>
              )}

              <Section title="Committees" count={detail.committees.length}>
                {detail.committees.length === 0 ? (
                  <EmptyNote>No committee memberships.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.committees.map((committee) => (
                      <Card key={committee._id}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">
                              {committee.session?.session || "Session"} · {committee.session?.batch || "Batch"} ·
                              Semester {committee.semester}
                            </p>
                            <p className="text-xs text-muted">
                              {formatDate(committee.start)} – {formatDate(committee.end)}
                            </p>
                          </div>
                          <Badge>{committeeRole(committee, detail.teacher.id)}</Badge>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </Section>

              <Section title="Course assignments" count={detail.assignments.length}>
                {detail.assignments.length === 0 ? (
                  <EmptyNote>No examiner assignments.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.assignments.map((assignment) => (
                      <Card key={assignment._id}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">
                              {assignment.course?.course_code || "Course"} — {assignment.course?.course_name || ""}
                            </p>
                            <p className="text-xs text-muted">
                              {assignment.session?.session || "Session"} · Semester {assignment.semester}
                            </p>
                          </div>
                          <Badge>{assignmentRole(assignment, detail.teacher.id)}</Badge>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </Section>

              <Section title="Invigilation duties" count={detail.duties.length}>
                {detail.duties.length === 0 ? (
                  <EmptyNote>No invigilation duties.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.duties.map((duty) => (
                      <Card key={duty._id}>
                        <p className="text-sm font-semibold">
                          {duty.course?.course_code || "Course"} — {duty.course?.course_name || ""}
                        </p>
                        <p className="text-xs text-muted">
                          {formatDate(duty.date)} · {duty.time} · {duty.session?.session || "Session"}
                        </p>
                      </Card>
                    ))}
                  </div>
                )}
              </Section>
            </>
          )}
        </Drawer>
      )}
    </div>
  );
}
