import { useCallback, useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  Card,
  DetailRow,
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

const names = (people) => people.map((person) => person.name).join(", ") || "Not assigned";

function TeacherSelect({ id, label, value, onChange, teachers, exclude, optional }) {
  return (
    <div className="mb-4">
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="">{optional ? "Not assigned" : "Select a teacher…"}</option>
        {teachers
          .filter((teacher) => teacher._id === value || !exclude.includes(teacher._id))
          .map((teacher) => (
            <option key={teacher._id} value={teacher._id}>
              {teacher.name}
            </option>
          ))}
      </select>
    </div>
  );
}

// Keeps people who were assigned earlier but are no longer active in the list.
function withAssigned(teachers, people) {
  const known = new Set(teachers.map((teacher) => teacher._id));
  return [...teachers, ...people.filter((person) => person && !known.has(person._id))];
}

// Edits one of the two. The other is sent back unchanged.
function ExaminerForm({ row, which, teachers, onClose, onSave }) {
  const first = row.firstExaminers.map((teacher) => teacher._id);
  const [second, setSecond] = useState(row.secondExaminer?._id || "");
  const [third, setThird] = useState(row.thirdExaminer?.teacher._id || "");
  const [count, setCount] = useState(row.thirdExaminer?.studentCount ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const options = withAssigned(teachers, [
    row.secondExaminer,
    row.thirdExaminer?.teacher,
  ]);
  const canAddThird = first.length > 0 && second;
  const chosen = [...first, second, third].filter(Boolean);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(
      (await onSave(`assignments/${row.course._id}`, {
        secondExaminer: second || null,
        thirdExaminer: third
          ? { teacher: third, ...(count === "" ? {} : { studentCount: Number(count) }) }
          : null,
      })) || ""
    );
    setBusy(false);
  }

  return (
    <Modal title={`Assign ${which} examiner`} subtitle={`${row.course.course_code} · ${row.course.course_name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <DetailRow label="First Examiner" value={names(row.firstExaminers)} />
        <p className="mb-4 mt-1 text-xs text-[#8f8f9a]">
          The First Examiner teaches the course. The admin records this under Course teachers.
        </p>
        {which === "third" ? (
          <DetailRow label="Second Examiner" value={row.secondExaminer?.name || "Not assigned"} />
        ) : (
          <TeacherSelect id="second" label="Second Examiner" value={second} onChange={setSecond} teachers={options} exclude={chosen} optional />
        )}
        {which === "third" && !canAddThird && !third && (
          <p className="my-4 text-sm text-[#ffd9dc]">Assign the first and second examiners before a third.</p>
        )}
        {which === "third" && (canAddThird || third) && (
          <div className="mt-4">
            <TeacherSelect id="third" label="Third Examiner (only if needed)" value={third} onChange={setThird} teachers={options} exclude={chosen} optional />
          </div>
        )}
        {which === "third" && third && (
          <div className="mb-4">
            <label className={labelClass} htmlFor="count">
              Scripts for the Third Examiner (optional)
            </label>
            <input id="count" type="number" min="0" value={count} onChange={(event) => setCount(event.target.value)} className={inputClass} />
          </div>
        )}
        <ErrorBanner>{error}</ErrorBanner>
        <button type="submit" disabled={busy} className={primaryButtonClass}>
          {busy ? "Saving…" : "Save examiner"}
        </button>
      </form>
    </Modal>
  );
}

function TabulatorForm({ committee, tabulators, teachers, onClose, onSave }) {
  const [one, setOne] = useState(tabulators[0]?._id || "");
  const [two, setTwo] = useState(tabulators[1]?._id || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const members = [committee.chairman, committee.member1, committee.member2].map((t) => t?._id);
  const options = withAssigned(teachers, tabulators);

  async function submit(event) {
    event.preventDefault();
    if (!one || !two) return setError("Select two tabulators.");
    setBusy(true);
    setError((await onSave("tabulators", { tabulator1: one, tabulator2: two })) || "");
    return setBusy(false);
  }

  return (
    <Modal title="Assign tabulators" subtitle="Two teachers who are not committee members" onClose={onClose}>
      <form onSubmit={submit}>
        <TeacherSelect id="tab1" label="Tabulator 1" value={one} onChange={setOne} teachers={options} exclude={[...members, two]} />
        <TeacherSelect id="tab2" label="Tabulator 2" value={two} onChange={setTwo} teachers={options} exclude={[...members, one]} />
        <ErrorBanner>{error}</ErrorBanner>
        <button type="submit" disabled={busy} className={primaryButtonClass}>
          {busy ? "Saving…" : "Save tabulators"}
        </button>
      </form>
    </Modal>
  );
}

export default function ExaminersPanel({ committee, view, onChanged }) {
  const canEdit = committee.permissions.canManageExam;
  const [data, setData] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const base = `/api/committees/${committee._id}`;

  const load = useCallback(async () => {
    try {
      const [assignments, people] = await Promise.all([
        api.get(`${base}/assignments`),
        canEdit ? api.get(`${base}/teachers`) : null,
      ]);
      setData(assignments.data.data);
      setTeachers(people?.data.data || []);
    } catch (err) {
      setError(serverError(err, "Could not load the assignments"));
    }
  }, [base, canEdit]);

  useEffect(() => {
    load();
  }, [load]);

  // Returns an error message, or nothing when it worked.
  async function save(path, body) {
    try {
      const res = await api.put(`${base}/${path}`, body);
      setData(res.data.data);
      setEditing(null);
      setNotice("Saved.");
      if (path === "tabulators") onChanged();
      return null;
    } catch (err) {
      return serverError(err, "Could not save");
    }
  }

  // "Saved." belongs to the view it happened in.
  useEffect(() => {
    setNotice("");
  }, [view]);

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!data) return <EmptyNote>Loading assignments…</EmptyNote>;
  const { assignments, tabulators, progress } = data;
  const third = view === "third-examiner";

  return (
    <div>
      {notice && (
        <p role="status" className="mb-4 text-sm text-[#b7ecc6]">
          {notice}
        </p>
      )}
      {view !== "tabulators" && (
        <Section title={`Examiners · ${progress.complete} of ${progress.total} courses complete`}>
          {assignments.length === 0 ? (
            <EmptyNote>No courses are listed for these semesters yet. The admin adds them.</EmptyNote>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#45454e]">
              <table className="w-full text-left text-[15px]">
                <thead>
                  <tr className="border-b border-[#45454e] bg-[#2e2e35] text-sm text-[#b9b9c2]">
                    {["Course", "First Examiner", "Second Examiner", ...(third ? ["Third Examiner"] : ["Status"]), ""].map((title) => (
                      <th key={title} className="px-4 py-3 font-semibold">
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((row) => (
                    <tr key={`${row.semester}-${row.course._id}`} className="border-b border-[#45454e] align-top last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{row.course.course_code}</p>
                        <p className="text-sm text-[#b9b9c2]">{row.course.course_name}</p>
                        <p className="text-xs text-[#8f8f9a]">
                          Semester {row.semester} · {row.course.course_type}
                        </p>
                      </td>
                      <td className="px-4 py-3">{names(row.firstExaminers)}</td>
                      <td className="px-4 py-3">{row.secondExaminer?.name || "Not assigned"}</td>
                      {third && (
                        <td className="px-4 py-3">
                          {row.thirdExaminer
                            ? `${row.thirdExaminer.teacher.name}${row.thirdExaminer.studentCount ? ` (${row.thirdExaminer.studentCount} scripts)` : ""}`
                            : "Not needed"}
                        </td>
                      )}
                      {!third && (
                        <td className="px-4 py-3">
                          <Badge tone={row.complete ? "success" : "default"}>{row.complete ? "Complete" : "Pending"}</Badge>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        {canEdit && (
                          <button type="button" onClick={() => setEditing(row)} className={ghostButtonClass}>
                            {(third ? row.thirdExaminer : row.secondExaminer) ? "Change" : "Assign"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      {view === "tabulators" && (
        <Card className="max-w-xl">
          <Section
            title="Tabulators"
            action={
              canEdit && (
                <button type="button" onClick={() => setEditing("tabulators")} className={ghostButtonClass}>
                  {tabulators.length ? "Change tabulators" : "Assign tabulators"}
                </button>
              )
            }
          >
            <DetailRow label="Tabulator 1" value={tabulators[0]?.name || "Not assigned"} />
            <DetailRow label="Tabulator 2" value={tabulators[1]?.name || "Not assigned"} />
          </Section>
        </Card>
      )}

      {editing === "tabulators" && (
        <TabulatorForm committee={committee} tabulators={tabulators} teachers={teachers} onClose={() => setEditing(null)} onSave={save} />
      )}
      {editing && editing !== "tabulators" && (
        <ExaminerForm row={editing} which={third ? "third" : "second"} teachers={teachers} onClose={() => setEditing(null)} onSave={save} />
      )}
    </div>
  );
}
