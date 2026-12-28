import { useCallback, useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  EmptyNote,
  ErrorBanner,
  Modal,
  Section,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  serverError,
} from "../chairman/ui.jsx";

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
          <div>
            <label className={labelClass} htmlFor="r-course">
              Course
            </label>
            <select id="r-course" value={form.course} onChange={set("course")} className={inputClass}>
              <option value="">Select a course…</option>
              {courses.map(({ semester, course }) => (
                <option key={course._id} value={course._id}>
                  {course.course_code} · {course.course_name} (Semester {semester})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="r-day">
              Date
            </label>
            <input id="r-day" type="date" value={day} onChange={set("day")} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="r-start">
              Starts at
            </label>
            <input id="r-start" type="time" value={startTime} onChange={set("startTime")} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="r-end">
              Ends at
            </label>
            <input id="r-end" type="time" value={endTime} onChange={set("endTime")} className={inputClass} />
          </div>
        </div>

        <fieldset className="mb-4">
          <legend className={labelClass}>
            Invigilators · {chosen.length} selected, {range} needed to publish
          </legend>
          {!teachers ? (
            <EmptyNote>{periodReady ? "Checking who is free…" : "Enter the date and time first to see who is free."}</EmptyNote>
          ) : (
            <div className="grid max-h-60 gap-1 overflow-y-auto rounded-xl border border-[#55555f] p-3 sm:grid-cols-2">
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
                      {teacher.busy && <span className="block text-xs text-[#ffd9dc]">Busy: {teacher.busy}</span>}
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
        <button type="submit" disabled={busy || clashes.length > 0} className={primaryButtonClass}>
          {busy ? "Saving…" : "Save exam"}
        </button>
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
            className={kind === key ? primaryButtonClass : ghostButtonClass}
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
      saved(res.data.data, isPublish ? "Routine published." : "Exam deleted.");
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
  if (!data) return <EmptyNote>Loading the routine…</EmptyNote>;
  const drafts = data.routines.filter((row) => row.status === "draft").length;

  return (
    <div>
      {notice && (
        <p role="status" className="mb-4 text-sm text-[#b7ecc6]">
          {notice}
        </p>
      )}
      <Section
        title={`${LABELS[kind]} examination routine`}
        count={data.routines.length}
        action={
          canEdit && (
            publishing ? (
              <button type="button" onClick={() => ask("publish")} disabled={drafts === 0} className={primaryButtonClass}>
                Publish {kind} routine
              </button>
            ) : (
              <button type="button" onClick={() => setForm({})} className={primaryButtonClass}>
                Add exam
              </button>
            )
          )
        }
      >
        {canEdit && data.routines.length > 0 && (
          <p className="mb-3 text-sm text-[#b9b9c2]">
            {drafts === 0
              ? "Every exam here is published."
              : `${drafts} draft ${drafts === 1 ? "exam is" : "exams are"} not published yet.`}
          </p>
        )}
        {data.routines.length === 0 ? (
          <EmptyNote>No {kind} exams have been scheduled yet.</EmptyNote>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#45454e]">
            <table className="w-full text-left text-[15px]">
              <thead>
                <tr className="border-b border-[#45454e] bg-[#2e2e35] text-sm text-[#b9b9c2]">
                  {["Date and time", "Course", "Invigilators", "Status", ""].map((title) => (
                    <th key={title} className="px-4 py-3 font-semibold">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.routines.map((row) => (
                  <tr key={row._id} className="border-b border-[#45454e] align-top last:border-0">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-semibold">{formatDay(row.day)}</p>
                      <p className="text-sm text-[#b9b9c2]">
                        {row.startTime}
                        {row.endTime && `–${row.endTime}`}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{row.course?.course_code}</p>
                      <p className="text-sm text-[#b9b9c2]">{row.course?.course_name}</p>
                      <p className="text-xs text-[#8f8f9a]">Semester {row.semester}</p>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {row.invigilators.map((t) => t.name).join(", ") || "None yet"}
                      {row.invigilators.length < data.limits.min && (
                        <p className="mt-1 text-xs text-[#ffd9dc]">
                          {data.limits.min - row.invigilators.length} more needed
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={row.status === "published" ? "success" : "default"}>{row.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {canEdit && !publishing && (
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setForm({ routine: row })} className={ghostButtonClass}>
                            Edit
                          </button>
                          <button type="button" onClick={() => ask(row)} className={ghostButtonClass}>
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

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
        <Modal
          title={asking === "publish" ? `Publish the ${kind} routine?` : `Delete the ${asking.course?.course_code} exam?`}
          onClose={() => setAsking(null)}
        >
          <p className="mb-5 text-[15px] text-[#b9b9c2]">
            {asking === "publish"
              ? `${drafts} draft ${drafts === 1 ? "exam" : "exams"} will be published, and the invigilators will see their duties.`
              : "It will be removed from the routine, and its invigilators will be free at that time."}
          </p>
          <ErrorBanner>{askError}</ErrorBanner>
          <div className="flex gap-3">
            <button type="button" onClick={() => setAsking(null)} className={ghostButtonClass}>
              Cancel
            </button>
            <button type="button" onClick={confirm} disabled={busy} className={primaryButtonClass}>
              {busy ? "Working…" : asking === "publish" ? "Publish routine" : "Delete exam"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
