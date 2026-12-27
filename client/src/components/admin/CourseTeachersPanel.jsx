import { useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  EmptyNote,
  ErrorBanner,
  Modal,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  serverError,
} from "../chairman/ui.jsx";

const URL = "/api/admin/course-teachers";
const MAX_TEACHERS = 4;

export default function CourseTeachersPanel() {
  const [batches, setBatches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [batch, setBatch] = useState("");
  const [semester, setSemester] = useState(1);
  const [rows, setRows] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/admin/batches"), api.get("/api/admin/teachers")])
      .then(([batchRes, teacherRes]) => {
        setBatches(batchRes.data.batches || []);
        setTeachers((teacherRes.data.teachers || []).filter((teacher) => teacher.status === "active"));
      })
      .catch((err) => setError(serverError(err, "Could not load batches and teachers")));
  }, []);

  useEffect(() => {
    if (!batch) return undefined;
    let cancelled = false;
    setRows(null);
    setError("");
    setNotice("");
    api
      .get(URL, { params: { batch, semester } })
      .then(({ data }) => {
        if (!cancelled) setRows(data.data);
      })
      .catch((err) => {
        if (!cancelled) setError(serverError(err, "Could not load the courses"));
      });
    return () => {
      cancelled = true;
    };
  }, [batch, semester]);

  function chooseBatch(event) {
    const chosen = batches.find((item) => item.id === event.target.value);
    setBatch(event.target.value);
    if (chosen) setSemester(chosen.current_semester);
  }

  // Returns an error message, or nothing when it worked.
  async function save(courseId, selected) {
    try {
      const { data } = await api.put(`${URL}/${courseId}`, { batch, semester, teachers: selected });
      setRows(data.data);
      setEditing(null);
      setNotice("Saved.");
      return null;
    } catch (err) {
      return serverError(err, "Could not save");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Course teachers</h1>
      <p className="mb-6 mt-1 text-[15px] text-[#b9b9c2]">
        Record who teaches each course. That teacher is the First Examiner in the batch&apos;s examination.
      </p>
      <div className="mb-6 grid max-w-xl gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="ct-batch">
            Batch
          </label>
          <select id="ct-batch" value={batch} onChange={chooseBatch} className={inputClass}>
            <option value="">Select a batch…</option>
            {batches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.session} · {item.batch}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="ct-semester">
            Semester
          </label>
          <select
            id="ct-semester"
            value={semester}
            onChange={(event) => setSemester(Number(event.target.value))}
            className={inputClass}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ErrorBanner>{error}</ErrorBanner>
      {notice && (
        <p role="status" className="mb-4 text-sm text-[#b7ecc6]">
          {notice}
        </p>
      )}
      {!batch && <EmptyNote>Select a batch to see its courses.</EmptyNote>}
      {batch && !rows && !error && <EmptyNote>Loading courses…</EmptyNote>}
      {rows?.length === 0 && <EmptyNote>No courses are listed for this semester. Add them under Courses.</EmptyNote>}
      {rows?.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-[#45454e]">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-[#45454e] bg-[#2e2e35] text-sm text-[#b9b9c2]">
                {["COURSE", "TYPE", "TEACHER", ""].map((title) => (
                  <th key={title} className="px-5 py-3 font-semibold">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.course._id} className="border-b border-[#45454e] last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-semibold">{row.course.course_code}</p>
                    <p className="text-sm text-[#b9b9c2]">{row.course.course_name}</p>
                  </td>
                  <td className="px-5 py-3 text-[#b9b9c2]">{row.course.course_type}</td>
                  <td className="px-5 py-3">
                    {row.teachers.map((teacher) => teacher.name).join(", ") || "Not recorded"}
                  </td>
                  <td className="px-5 py-3">
                    <button type="button" onClick={() => setEditing(row)} className={ghostButtonClass}>
                      {row.teachers.length ? "Change" : "Set teacher"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <TeachersForm
          row={editing}
          teachers={teachers}
          onClose={() => setEditing(null)}
          onSave={(selected) => save(editing.course._id, selected)}
        />
      )}
    </div>
  );
}

function TeachersForm({ row, teachers, onClose, onSave }) {
  const [selected, setSelected] = useState(
    row.teachers.length ? row.teachers.map((teacher) => teacher._id) : [""]
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Keeps a teacher who was recorded earlier but is no longer active in the list.
  const known = new Set(teachers.map((teacher) => teacher.id));
  const options = [
    ...teachers,
    ...row.teachers.filter((t) => !known.has(t._id)).map((t) => ({ id: t._id, name: t.name })),
  ];

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError((await onSave(selected.filter(Boolean))) || "");
    setBusy(false);
  }

  return (
    <Modal title="Course teacher" subtitle={`${row.course.course_code} · ${row.course.course_name}`} onClose={onClose}>
      <form onSubmit={submit}>
        {selected.map((value, index) => (
          <div key={index} className="mb-4">
            <label className={labelClass} htmlFor={`ct-${index}`}>
              {index === 0 ? "Teacher" : `Joint teacher ${index + 1}`}
            </label>
            <select
              id={`ct-${index}`}
              value={value}
              onChange={(event) =>
                setSelected(selected.map((item, i) => (i === index ? event.target.value : item)))
              }
              className={inputClass}
            >
              <option value="">Not recorded</option>
              {options
                .filter((teacher) => teacher.id === value || !selected.includes(teacher.id))
                .map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </option>
                ))}
            </select>
          </div>
        ))}
        {selected.length < MAX_TEACHERS && (
          <button type="button" onClick={() => setSelected([...selected, ""])} className="mb-4 text-sm underline">
            Add another teacher of this course
          </button>
        )}
        <ErrorBanner>{error}</ErrorBanner>
        <button type="submit" disabled={busy} className={primaryButtonClass}>
          {busy ? "Saving…" : "Save"}
        </button>
      </form>
    </Modal>
  );
}
