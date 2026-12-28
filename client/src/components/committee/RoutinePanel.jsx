import { useCallback, useEffect, useState } from "react";

import api from "../../api/client.js";
import RoutineCopies from "../RoutineCopies.jsx";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  DialogActions,
  EmptyNote,
  ErrorBanner,
  Field,
  Loading,
  Modal,
  Notice,
  Section,
  dangerGhostButtonClass,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  segmentClass,
  serverError,
} from "../ui/index.jsx";

const LABELS = { theory: "Theory", lab: "Lab" };

export function formatDay(day) {
  return new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function RoutineForm({ kind, base, routine, courses, limits, onClose, onSaved }) {
  const [form, setForm] = useState({
    course: routine?.course._id || "",
    day: routine?.day || "",
    startTime: routine?.startTime || "",
    endTime: routine?.endTime || "",
  });
  const [chosen, setChosen] = useState(routine ? routine.invigilators.map((t) => t._id) : []);
  const [teachers, setTeachers] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { day, startTime, endTime } = form;
  const periodReady = Boolean(day && startTime && endTime && startTime < endTime);
  const routineId = routine?._id;
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  // Who is free depends on the date and time, so ask again when they change.
  useEffect(() => {
    if (!periodReady) {
      setTeachers(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post(`${base}/invigilators`, {
          day,
          startTime,
          endTime,
          ...(routineId ? { exclude: routineId } : {}),
        });
        if (!cancelled) setTeachers(data.data);
      } catch (err) {
        if (!cancelled) setError(serverError(err, "Could not load teachers"));
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [base, day, startTime, endTime, periodReady, routineId]);

  const clashes = (teachers || []).filter((t) => t.busy && chosen.includes(t._id));
  const range = limits.min === limits.max ? limits.min : `${limits.min}–${limits.max}`;

  function toggle(id) {
    setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.course) return setError("Select a course.");
    if (!periodReady) return setError("Enter the date, and an end time after the start time.");
    setBusy(true);
    setError("");
    const body = { ...form, invigilators: chosen };
    try {
      const res = routine
        ? await api.put(`${base}/routines/${routine._id}`, body)
        : await api.post(`${base}/routines/${kind}`, body);
      return onSaved(res.data.data, "Exam saved.");
    } catch (err) {
      setError(serverError(err, "Could not save the exam"));
      return setBusy(false);
    }
  }

  return (
    <Modal wide title={`${routine ? "Edit" : "Add"} ${kind} exam`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <Field id="r-course" label="Course" required className="">
            <select id="r-course" value={form.course} onChange={set("course")} className={inputClass}>
              <option value="">Select a course…</option>
              {courses.map(({ semester, course }) => (
                <option key={course._id} value={course._id}>
                  {course.course_code} · {course.course_name} (Semester {semester})
                </option>
              ))}
            </select>
          </Field>
          <Field id="r-day" label="Date" required className="">
            <input id="r-day" type="date" value={day} onChange={set("day")} className={inputClass} />
          </Field>
          <Field id="r-start" label="Starts at" required className="">
            <input id="r-start" type="time" value={startTime} onChange={set("startTime")} className={inputClass} />
          </Field>
          <Field id="r-end" label="Ends at" required className="">
            <input id="r-end" type="time" value={endTime} onChange={set("endTime")} className={inputClass} />
          </Field>
        </div>

        <fieldset className="mb-4">
          <legend className={labelClass}>
            Invigilators · {chosen.length} selected, {range} needed to publish
          </legend>
          {!teachers ? (
            <EmptyNote>
              {periodReady ? "Checking who is free…" : "Enter the date and time first to see who is free."}
            </EmptyNote>
          ) : (
            <div className="grid max-h-60 gap-1 overflow-y-auto rounded-md border border-line-strong p-3 sm:grid-cols-2">
              {teachers.map((teacher) => {
                const picked = chosen.includes(teacher._id);
                return (
                  <label key={teacher._id} className="flex items-start gap-2 p-1 text-[15px]">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={picked}
                      disabled={!picked && (Boolean(teacher.busy) || chosen.length >= limits.max)}
                      onChange={() => toggle(teacher._id)}
                    />
                    <span>
                      {teacher.name}
                      {teacher.busy && <span className="block text-xs text-muted">Busy: {teacher.busy}</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>
        {clashes.length > 0 && (
          <ErrorBanner>
            Already on duty at this time: {clashes.map((t) => t.name).join(", ")}. Remove them or change the time.
          </ErrorBanner>
        )}
        <ErrorBanner>{error}</ErrorBanner>
        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy || clashes.length > 0} className={primaryButtonClass}>
            {busy ? "Saving…" : "Save exam"}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}

// Exams are prepared in the "generate" view and made official in the "publish" view.
export default function RoutinePanel({ committee, view }) {
  const [kind, setKind] = useState("theory");
  return (
    <div>
      <div role="group" aria-label="Kind of exam" className="mb-6 flex gap-2">
        {Object.entries(LABELS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={kind === key}
            onClick={() => setKind(key)}
            className={segmentClass(kind === key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Routine key={`${kind}-${view}`} committee={committee} kind={kind} publishing={view === "publish"} />
    </div>
  );
}

function Routine({ committee, kind, publishing }) {
  const canEdit = committee.permissions.canManageExam;
  const base = `/api/committees/${committee._id}`;
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [asking, setAsking] = useState(null); // "publish", or the exam to delete
  const [error, setError] = useState("");
  const [askError, setAskError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`${base}/routines/${kind}`);
      setData(res.data.data);
    } catch (err) {
      setError(serverError(err, "Could not load the routine"));
    }
  }, [base, kind]);

  useEffect(() => {
    load();
  }, [load]);

  function saved(next, message) {
    setData(next);
    setForm(null);
    setAsking(null);
    setNotice(message);
  }

  async function confirm() {
    setBusy(true);
    setAskError("");
    try {
      const isPublish = asking === "publish";
      const res = isPublish
        ? await api.post(`${base}/routines/${kind}/publish`)
        : await api.delete(`${base}/routines/${asking._id}`);
      saved(
        res.data.data,
        isPublish ? "Routine published. Its invigilators were sent the Invigilator Copy." : "Exam deleted.",
      );
    } catch (err) {
      setAskError(serverError(err, "That did not work"));
    } finally {
      setBusy(false);
    }
  }

  function ask(what) {
    setAskError("");
    setAsking(what);
  }

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!data) return <Loading>Loading the routine…</Loading>;
  const drafts = data.routines.filter((row) => row.status === "draft").length;
  const semesters = [
    ...new Set(data.routines.filter((row) => row.status === "published").map((row) => row.semester)),
  ].sort((a, b) => a - b);
  const columns = [
    {
      key: "time",
      title: "Date and time",
      sort: (row) => `${row.day} ${row.startTime}`,
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="font-semibold">{formatDay(row.day)}</p>
          <p className="text-muted">
            {row.startTime}
            {row.endTime && `–${row.endTime}`}
          </p>
        </div>
      ),
    },
    {
      key: "course",
      title: "Course",
      sort: (row) => row.course?.course_code,
      render: (row) => (
        <>
          <p className="font-semibold">{row.course?.course_code}</p>
          <p>{row.course?.course_name}</p>
          <p className="text-xs text-muted">Semester {row.semester}</p>
        </>
      ),
    },
    {
      key: "invigilators",
      title: "Invigilators",
      render: (row) => (
        <>
          {row.invigilators.map((t) => t.name).join(", ") || "None yet"}
          {row.invigilators.length < data.limits.min && (
            <p className="mt-1 text-xs font-semibold text-warning-ink">
              {data.limits.min - row.invigilators.length} more needed
            </p>
          )}
        </>
      ),
    },
    {
      key: "status",
      title: "Status",
      sort: (row) => row.status,
      render: (row) => <Badge tone={row.status === "published" ? "success" : "warning"}>{row.status}</Badge>,
    },
  ];
  if (canEdit && !publishing) {
    columns.push({
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <div className="flex gap-2 md:justify-end">
          <button type="button" onClick={() => setForm({ routine: row })} className={ghostButtonClass}>
            Edit
          </button>
          <button type="button" onClick={() => ask(row)} className={dangerGhostButtonClass}>
            Delete
          </button>
        </div>
      ),
    });
  }

  return (
    <div>
      <Notice>{notice}</Notice>
      <Section
        title={`${LABELS[kind]} examination routine`}
        count={data.routines.length}
        action={
          canEdit &&
          (publishing ? (
            <button type="button" onClick={() => ask("publish")} disabled={drafts === 0} className={primaryButtonClass}>
              Publish {kind} routine
            </button>
          ) : (
            <button type="button" onClick={() => setForm({})} className={primaryButtonClass}>
              Add exam
            </button>
          ))
        }
      >
        {canEdit && data.routines.length > 0 && (
          <p className="mb-3 text-sm text-muted">
            {drafts === 0
              ? "Every exam here is published."
              : `${drafts} draft ${drafts === 1 ? "exam is" : "exams are"} not published yet.`}
          </p>
        )}
        <DataTable
          label={`${LABELS[kind]} examination routine`}
          columns={columns}
          rows={data.routines}
          rowKey={(row) => row._id}
          pageSize={25}
          empty={`No ${kind} exams have been scheduled yet.`}
        />
      </Section>
      {(publishing || !canEdit) && semesters.length > 0 && (
        <Section title="PDF copies">
          <p className="mb-3 text-sm text-muted">
            Every invigilator already has the Invigilator Copy on their own dashboard. Download the Student Copy to
            share it with students; it does not name the invigilators.
          </p>
          <RoutineCopies
            rows={semesters.map((semester) => ({
              session: committee.session._id,
              batch: committee.session.batch,
              semester,
              kind,
            }))}
            copies={["invigilator", "student"]}
          />
        </Section>
      )}

      {form && (
        <RoutineForm
          kind={kind}
          base={base}
          routine={form.routine}
          courses={data.courses}
          limits={data.limits}
          onClose={() => setForm(null)}
          onSaved={saved}
        />
      )}
      {asking && (
        <ConfirmDialog
          danger={asking !== "publish"}
          title={
            asking === "publish" ? `Publish the ${kind} routine?` : `Delete the ${asking.course?.course_code} exam?`
          }
          confirmLabel={asking === "publish" ? "Publish routine" : "Delete exam"}
          busy={busy}
          error={askError}
          onConfirm={confirm}
          onClose={() => setAsking(null)}
        >
          {asking === "publish"
            ? `${drafts} draft ${drafts === 1 ? "exam" : "exams"} will be published. Every invigilator gets the Invigilator Copy, and you can download the Student Copy.`
            : "It will be removed from the routine, and its invigilators will be free at that time."}
        </ConfirmDialog>
      )}
    </div>
  );
}
