import { useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  DataTable,
  DialogActions,
  EmptyNote,
  ErrorBanner,
  Field,
  Icon,
  Loading,
  Modal,
  Notice,
  PageIntro,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  serverError,
} from "../ui/index.jsx";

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

  const columns = [
    {
      key: "course",
      title: "Course",
      sort: (row) => row.course.course_code,
      render: (row) => (
        <>
          <p className="font-semibold">{row.course.course_code}</p>
          <p className="text-muted">{row.course.course_name}</p>
        </>
      ),
    },
    { key: "type", title: "Type", sort: (row) => row.course.course_type, render: (row) => row.course.course_type },
    {
      key: "teacher",
      title: "Teacher (First Examiner)",
      render: (row) =>
        row.teachers.map((teacher) => teacher.name).join(", ") || <Badge tone="warning">Not recorded</Badge>,
    },
    {
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <button type="button" onClick={() => setEditing(row)} className={ghostButtonClass}>
          {row.teachers.length ? "Change" : "Set teacher"}
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageIntro>
        Record who teaches each course. That teacher is the First Examiner in the batch&apos;s examination.
      </PageIntro>
      <div className="mb-6 grid max-w-xl gap-4 sm:grid-cols-2">
        <Field id="ct-batch" label="Batch" required className="">
          <select id="ct-batch" value={batch} onChange={chooseBatch} className={inputClass}>
            <option value="">Select a batch…</option>
            {batches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.session} · {item.batch}
              </option>
            ))}
          </select>
        </Field>
        <Field id="ct-semester" label="Semester" required className="">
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
        </Field>
      </div>

      <ErrorBanner>{error}</ErrorBanner>
      <Notice>{notice}</Notice>
      {!batch && <EmptyNote>Select a batch to see its courses.</EmptyNote>}
      {batch && !rows && !error && <Loading>Loading courses…</Loading>}
      {rows && (
        <DataTable
          label="Course teachers"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.course._id}
          pageSize={15}
          empty="No courses are listed for this semester. Add them under Courses."
        />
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
  const [selected, setSelected] = useState(row.teachers.length ? row.teachers.map((teacher) => teacher._id) : [""]);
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
              onChange={(event) => setSelected(selected.map((item, i) => (i === index ? event.target.value : item)))}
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
          <button type="button" onClick={() => setSelected([...selected, ""])} className={`${ghostButtonClass} mb-4`}>
            <Icon name="plus" />
            Add another teacher of this course
          </button>
        )}
        <ErrorBanner>{error}</ErrorBanner>
        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Saving…" : "Save teacher"}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}
