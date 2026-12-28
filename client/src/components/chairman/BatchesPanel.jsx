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
import { termLabel } from "./semesterTerms.js";

function personName(person) {
  return person?.name || "—";
}

export default function BatchesPanel() {
  const [batches, setBatches] = useState([]);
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
    (async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await api.get("/api/chairman/batches");
        if (!cancelled) setBatches(data.batches || []);
      } catch (err) {
        if (!cancelled) setError(serverError(err, "Failed to load batches"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function openBatch(batch) {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setSelected(batch);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/api/chairman/batches/${batch.id}`);
      if (requestRef.current === requestId) setDetail(data.data);
    } catch (err) {
      if (requestRef.current === requestId) {
        setDetailError(serverError(err, "Failed to load batch details"));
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

  const needle = query.trim().toLowerCase();
  const visible = batches.filter((batch) => {
    if (status && batch.status !== status) return false;
    if (!needle) return true;
    return `${batch.session} ${batch.batch}`.toLowerCase().includes(needle);
  });

  const columns = [
    {
      key: "session",
      title: "Session and batch",
      sort: (row) => `${row.session} ${row.batch}`,
      render: (row) => (
        <>
          <span className="block font-semibold">
            {row.session} · {row.batch}
          </span>
          <span className="text-muted">{row.student_number} students</span>
        </>
      ),
    },
    {
      key: "semester",
      title: "Semester",
      sort: (row) => row.current_semester,
      render: (row) => row.current_semester,
    },
    {
      key: "status",
      title: "Status",
      sort: (row) => row.status,
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
    },
    {
      key: "work",
      title: "Examination work",
      render: (row) => (
        <>
          <span className="block">
            {row.assignments} assignments, {row.routines} routines, {row.committees} committees
          </span>
          {row.active_committee_semesters.length > 0 && (
            <span className="text-muted">Active committee: semester {row.active_committee_semesters.join(", ")}</span>
          )}
        </>
      ),
    },
    {
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => openBatch(row)}
          aria-label={`View details of ${row.session}, ${row.batch}`}
          className={ghostButtonClass}
        >
          View details
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageIntro>Review running batches, semester courses, examiner assignments, and routines.</PageIntro>
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput label="Search by session or batch" value={query} onChange={setQuery} />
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
        <Loading>Loading batches…</Loading>
      ) : (
        <DataTable
          label="Batches"
          columns={columns}
          rows={visible}
          rowKey={(row) => row.id}
          empty="No batches match the current filters."
        />
      )}

      {selected && (
        <Drawer
          title={`${selected.session} · ${selected.batch}`}
          subtitle={`Current semester ${selected.current_semester}`}
          onClose={closeDetail}
        >
          {detailLoading && <Loading>Loading batch details…</Loading>}
          <ErrorBanner>{detailError}</ErrorBanner>
          {detail && (
            <>
              <div className="mb-5 flex flex-wrap gap-2">
                <Badge tone={statusTone(detail.batch.status)}>{detail.batch.status}</Badge>
                <Badge>{detail.batch.student_number} students</Badge>
                <Badge>Semester {detail.batch.current_semester}</Badge>
              </div>

              <Section title="Batch information">
                <DetailRow label="Session" value={detail.batch.session} />
                <DetailRow label="Batch" value={detail.batch.batch} />
                <DetailRow label="Current semester" value={detail.batch.current_semester} />
                <DetailRow label="Students" value={detail.batch.student_number} />
                <DetailRow label="Created" value={formatDate(detail.batch.createdAt)} />
              </Section>

              <Section title="Courses this semester" count={detail.courses.length}>
                {detail.courses.length === 0 ? (
                  <EmptyNote>No courses are mapped to this semester.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.courses.map((course) => (
                      <Card key={course.id} className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">
                            {course.course_code} — {course.course_name}
                          </p>
                          <p className="text-xs text-muted">
                            {course.course_type} · {course.course_credit} credits
                          </p>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </Section>

              <Section title="Course assignments" count={detail.assignments.length}>
                {detail.assignments.length === 0 ? (
                  <EmptyNote>No examiner assignments for this semester.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.assignments.map((assignment) => (
                      <Card key={assignment._id}>
                        <p className="text-sm font-semibold">
                          {assignment.course?.course_code || "Course"} — {assignment.course?.course_name || ""}
                        </p>
                        <dl className="mt-2 grid gap-1 text-xs text-muted">
                          <div className="flex gap-2">
                            <dt className="shrink-0 font-semibold">First examiner(s):</dt>
                            <dd>{(assignment.firstExaminers || []).map(personName).join(", ") || "—"}</dd>
                          </div>
                          <div className="flex gap-2">
                            <dt className="shrink-0 font-semibold">Second examiner:</dt>
                            <dd>{personName(assignment.secondExaminer)}</dd>
                          </div>
                          <div className="flex gap-2">
                            <dt className="shrink-0 font-semibold">Third examiner:</dt>
                            <dd>
                              {personName(assignment.thirdExaminer?.teacher)}
                              {assignment.thirdExaminer?.studentCount != null
                                ? ` (${assignment.thirdExaminer.studentCount} students)`
                                : ""}
                            </dd>
                          </div>
                        </dl>
                      </Card>
                    ))}
                  </div>
                )}
              </Section>

              <Section title="Routines" count={detail.routines.length}>
                {detail.routines.length === 0 ? (
                  <EmptyNote>No routines for this semester.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.routines.map((routine) => (
                      <Card key={routine._id}>
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold">
                            {routine.course?.course_code || "Course"} — {routine.course?.course_name || ""}
                          </p>
                          <p className="shrink-0 text-xs text-muted">
                            {formatDate(routine.date)} · {routine.time}
                          </p>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          Invigilators: {(routine.invigilators || []).map(personName).join(", ") || "—"}
                        </p>
                      </Card>
                    ))}
                  </div>
                )}
              </Section>

              <Section title="Examination committees" count={detail.committees.length}>
                {detail.committees.length === 0 ? (
                  <EmptyNote>No committees for this batch.</EmptyNote>
                ) : (
                  <div className="flex flex-col gap-2">
                    {detail.committees.map((committee) => (
                      <Card key={committee._id}>
                        <div className="mb-2 flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">{termLabel(committee.semester)}</p>
                            <p className="text-xs text-muted">
                              {formatDate(committee.start)} – {formatDate(committee.end)}
                            </p>
                          </div>
                          <Badge tone={statusTone(committee.status)}>{committee.status}</Badge>
                        </div>
                        <p className="text-xs text-muted">
                          Chairman: {personName(committee.chairman)} · Members: {personName(committee.member1)},{" "}
                          {personName(committee.member2)}
                        </p>
                        {(committee.tabulator1 || committee.tabulator2) && (
                          <p className="text-xs text-muted">
                            Tabulators:{" "}
                            {[committee.tabulator1, committee.tabulator2].filter(Boolean).map(personName).join(", ")}
                          </p>
                        )}
                        {committee.external?.name && (
                          <p className="text-xs text-muted">
                            External: {committee.external.name}
                            {committee.external.institution ? ` (${committee.external.institution})` : ""}
                          </p>
                        )}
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
