import { useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  ConfirmDialog,
  DataTable,
  DialogActions,
  ErrorBanner,
  Field,
  Icon,
  Loading,
  Modal,
  PageIntro,
  dangerGhostButtonClass,
  ghostButtonClass,
  inputClass,
  primaryButtonClass,
  serverError,
} from "../ui/index.jsx";

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function ordinal(n) {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

export default function CoursesPanel() {
  const [semester, setSemester] = useState(1);
  const [semesterMap, setSemesterMap] = useState({});
  const [allCourses, setAllCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addId, setAddId] = useState("");
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [asking, setAsking] = useState(null); // the course to take out of the semester
  const [removeError, setRemoveError] = useState("");

  // One course lives in exactly one semester: load every semester once so the
  // dropdown can hide/disable courses already attached elsewhere (backend 409s as backup).
  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [aRes, ...sRes] = await Promise.all([
        api.get("/api/admin/courses"),
        ...SEMESTERS.map((s) => api.get(`/api/admin/semester-courses/${s}`)),
      ]);
      setAllCourses(aRes.data.courses || []);
      const map = {};
      sRes.forEach((r, i) => {
        map[SEMESTERS[i]] = r.data.courses || [];
      });
      setSemesterMap(map);
      setAddId("");
    } catch (err) {
      setError(serverError(err, "Failed to load courses"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const courses = semesterMap[semester] || [];

  const totalCredits = courses.reduce((sum, c) => sum + (Number(c.course_credit) || 0), 0);
  // Course -> semester lookup for the one-course-one-semester rule.
  const assignedTo = {};
  Object.entries(semesterMap).forEach(([sem, list]) => {
    list.forEach((c) => {
      assignedTo[c.id] = Number(sem);
    });
  });
  const q = query.trim().toLowerCase();
  // Search covers only courses not yet attached to any semester.
  const addable = allCourses.filter((c) => !(c.id in assignedTo));
  const matches = addable
    .filter((c) => !q || c.course_code.toLowerCase().includes(q) || c.course_name.toLowerCase().includes(q))
    .sort((a, b) =>
      String(a.course_code).localeCompare(String(b.course_code), undefined, {
        numeric: true,
      }),
    );

  function pickCourse(c) {
    if (c.id in assignedTo && assignedTo[c.id] !== semester) return;
    setAddId(c.id);
    setQuery(`${c.course_code} — ${c.course_name}`);
    setPickerOpen(false);
  }

  async function handleAdd() {
    if (!addId) return;
    setAdding(true);
    setError("");
    try {
      const { data } = await api.post("/api/admin/semester-courses/courses", {
        semester,
        courseId: addId,
      });
      setSemesterMap((prev) => ({ ...prev, [semester]: data.courses || [] }));
      setAddId("");
      setQuery("");
    } catch (err) {
      setError(serverError(err, "Failed to add course"));
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove() {
    setRemoving(true);
    setRemoveError("");
    try {
      const { data } = await api.delete(`/api/admin/semester-courses/${semester}/courses/${asking.id}`);
      setSemesterMap((prev) => ({ ...prev, [semester]: data.courses || [] }));
      setAsking(null);
    } catch (err) {
      setRemoveError(serverError(err, "Failed to remove course"));
    } finally {
      setRemoving(false);
    }
  }

  const columns = [
    {
      key: "code",
      title: "Code",
      sort: (row) => row.course_code,
      render: (row) => <strong>{row.course_code}</strong>,
    },
    { key: "name", title: "Name", sort: (row) => row.course_name, render: (row) => row.course_name },
    { key: "type", title: "Type", sort: (row) => row.course_type, render: (row) => row.course_type },
    { key: "credit", title: "Credit", sort: (row) => Number(row.course_credit), render: (row) => row.course_credit },
    {
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => {
            setRemoveError("");
            setAsking(row);
          }}
          className={dangerGhostButtonClass}
        >
          Remove
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageIntro
        action={
          <button type="button" onClick={() => setShowCreate(true)} disabled={loading} className={ghostButtonClass}>
            <Icon name="plus" />
            New course
          </button>
        }
      >
        The courses of each semester. A course belongs to one semester only.
      </PageIntro>

      <Field id="semester" label="Semester" required className="mb-6 max-w-xs">
        <select
          id="semester"
          value={semester}
          onChange={(e) => {
            setSemester(Number(e.target.value));
            setAddId("");
            setQuery("");
            setPickerOpen(false);
          }}
          className={inputClass}
        >
          {SEMESTERS.map((s) => (
            <option key={s} value={s}>
              {ordinal(s)} Semester
            </option>
          ))}
        </select>
      </Field>

      <ErrorBanner>{error}</ErrorBanner>

      {loading ? (
        <Loading>Loading courses…</Loading>
      ) : (
        <>
          <div className="mb-6 rounded-lg border border-line bg-surface p-4">
            <label htmlFor="add-course" className="mb-1.5 block text-sm font-semibold">
              Add an existing course to {ordinal(semester)} Semester
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative w-full">
                <input
                  id="add-course"
                  type="text"
                  role="combobox"
                  aria-expanded={pickerOpen}
                  aria-controls="course-options"
                  aria-autocomplete="list"
                  value={query}
                  placeholder="Search by course code or title…"
                  autoComplete="off"
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setAddId("");
                    setPickerOpen(true);
                  }}
                  onFocus={() => setPickerOpen(true)}
                  // Stays open while moving into the list with the keyboard.
                  onBlur={(e) => {
                    if (!e.relatedTarget?.closest("#course-options")) setPickerOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setPickerOpen(false);
                  }}
                  className={inputClass}
                />
                {pickerOpen && (
                  <ul
                    id="course-options"
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) setPickerOpen(false);
                    }}
                    className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-line-strong bg-surface py-1 shadow-lg"
                  >
                    {matches.length === 0 ? (
                      <li className="px-4 py-2.5 text-sm text-muted">
                        No matching course. Courses already in a semester are not listed.
                      </li>
                    ) : (
                      matches.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => pickCourse(c)}
                            className="block w-full px-4 py-2.5 text-left text-sm hover:bg-sunken focus-visible:-outline-offset-2"
                          >
                            <span className="font-semibold">{c.course_code}</span>
                            <span className="text-muted"> — {c.course_name}</span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
              <button
                type="button"
                onClick={handleAdd}
                disabled={!addId || adding}
                className={`${primaryButtonClass} shrink-0`}
              >
                {adding ? "Adding…" : "Add course"}
              </button>
            </div>
          </div>

          <p className="mb-3 text-sm text-muted">
            {ordinal(semester)} Semester has {courses.length} {courses.length === 1 ? "course" : "courses"},{" "}
            {totalCredits} credits.
          </p>
          <DataTable
            key={semester}
            label={`Courses of ${ordinal(semester)} Semester`}
            columns={columns}
            rows={courses}
            rowKey={(row) => row.id}
            defaultSort="code"
            pageSize={15}
            empty="No courses in this semester yet."
          />

          {showCreate && (
            <CreateCourseModal
              semester={semester}
              onClose={() => setShowCreate(false)}
              onDone={() => {
                setShowCreate(false);
                loadAll();
              }}
              onError={setError}
            />
          )}
          {asking && (
            <ConfirmDialog
              danger
              title={`Remove ${asking.course_code}?`}
              confirmLabel="Remove course"
              busyLabel="Removing…"
              busy={removing}
              error={removeError}
              onConfirm={handleRemove}
              onClose={() => setAsking(null)}
            >
              {asking.course_name} will be taken out of {ordinal(semester)} Semester. The course itself is not deleted,
              so you can add it again.
            </ConfirmDialog>
          )}
        </>
      )}
    </div>
  );
}

// Creates a brand-new course (POST /api/admin/courses), optionally
// attaching it to the currently selected semester afterwards.
function CreateCourseModal({ semester, onClose, onDone, onError }) {
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("Theory");
  const [credit, setCredit] = useState("");
  const [addToSemester, setAddToSemester] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!code.trim()) {
      setError("Enter the course code.");
      return;
    }
    if (!title.trim()) {
      setError("Enter the course title.");
      return;
    }
    const creditNum = Number(credit);
    if (!Number.isFinite(creditNum) || creditNum < 0 || creditNum > 10) {
      setError("Credit must be a number between 0 and 10.");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/api/admin/courses", {
        course_code: code.trim(),
        course_name: title.trim(),
        course_type: type,
        course_credit: creditNum,
      });
      if (addToSemester && data.id) {
        await api.post("/api/admin/semester-courses/courses", {
          semester,
          courseId: data.id,
        });
      }
      onDone();
    } catch (err) {
      const msg = serverError(err, "Failed to create course");
      setError(msg);
      if (err.response?.status === 409) onError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="New course" subtitle="Adds a course to the course list." onClose={onClose}>
      <form onSubmit={onSubmit} noValidate>
        <Field id="c-code" label="Course code" required>
          <input
            id="c-code"
            type="text"
            placeholder="CSE101"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field id="c-title" label="Title" required>
          <input
            id="c-title"
            type="text"
            placeholder="Introduction to Programming"
            autoComplete="off"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="c-type" label="Type" required className="">
            <select id="c-type" value={type} onChange={(e) => setType(e.target.value)} className={inputClass}>
              <option value="Theory">Theory</option>
              <option value="Lab">Lab</option>
              <option value="Viva-Voce">Viva-Voce</option>
            </select>
          </Field>
          <Field id="c-credit" label="Credit" required>
            <input
              id="c-credit"
              type="number"
              min="0"
              max="10"
              step="0.5"
              placeholder="3"
              autoComplete="off"
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
        </div>
        <label className="mb-5 mt-2 flex cursor-pointer items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            checked={addToSemester}
            onChange={(e) => setAddToSemester(e.target.checked)}
            className="h-4 w-4"
          />
          Add to {ordinal(semester)} Semester after creating
        </label>
        <ErrorBanner>{error}</ErrorBanner>
        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Creating…" : "Create course"}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}
