import { useCallback, useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  Card,
  ConfirmDialog,
  EmptyNote,
  ErrorBanner,
  Loading,
  Modal,
  Notice,
  Section,
  Warning,
  formatDate,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  segmentClass,
  serverError,
} from "../ui/index.jsx";
import PdfViewer from "./PdfViewer.jsx";

const STATUS = { draft: "draft", verified: "finalized", published: "sent" };
const TONES = { draft: "default", verified: "info", published: "success" };
const cellInput = "w-full min-w-28 rounded-md border border-line-field bg-field px-2 py-1.5 text-sm";

const plain = (name) => name.trim().replace(/\s+/g, " ").toLowerCase();

// A name, and the account the document is sent to. The printed name may be spelled
// differently, in Bangla for example, so the two are kept apart.
function PersonCell({ label, row, teachers, onChange }) {
  function choose(event) {
    const teacher = event.target.value;
    const nameOf = (id) => teachers.find((item) => item._id === id)?.name;
    const untouched = !row.name || row.name === nameOf(row.teacher);
    onChange({ ...row, teacher, name: untouched && teacher ? nameOf(teacher) : row.name });
  }

  // Picking a name fills it in and links that teacher's account.
  function pick(event) {
    const teacher = teachers.find((item) => item._id === event.target.value);
    onChange({ ...row, teacher: teacher._id, name: teacher.name });
  }

  // Typing a teacher's exact name links their account.
  function link(event) {
    if (row.teacher || event.target.dataset.before === row.name) return;
    const found = teachers.filter((item) => plain(item.name) === plain(row.name));
    if (found.length === 1) onChange({ ...row, teacher: found[0]._id });
  }

  const picked = teachers.find((item) => item._id === row.teacher && item.name === row.name)?._id || "";
  const listed = !row.teacher || teachers.some((item) => item._id === row.teacher);
  return (
    <div className="flex flex-col gap-1.5">
      {/* The box to type in covers the dropdown except for its arrow, so a name can be picked or typed. */}
      <div className="relative">
        <input
          aria-label={label}
          value={row.name}
          maxLength={300}
          onFocus={(event) => {
            event.target.dataset.before = row.name;
          }}
          onBlur={link}
          onChange={(event) => onChange({ ...row, name: event.target.value })}
          className="absolute inset-y-0 left-0 z-10 w-[calc(100%-2rem)] rounded-l-md border border-r-0 border-line-field bg-field px-2 text-sm"
        />
        <select aria-label={`${label}, choose a teacher`} value={picked} onChange={pick} className={cellInput}>
          <option value="" hidden />
          {teachers.map((item) => (
            <option key={item._id} value={item._id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>
      <select aria-label={`${label}, account`} value={row.teacher} onChange={choose} className={cellInput}>
        <option value="">No account, will not receive it</option>
        {!listed && <option value={row.teacher}>Inactive teacher</option>}
        {teachers.map((item) => (
          <option key={item._id} value={item._id}>
            Send to {item.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function SectionTable({ section, rows, teachers, onChange, readOnly }) {
  const { columns, open, person } = section;
  const setRow = (index, next) => onChange(rows.map((row, i) => (i === index ? next : row)));
  const setCell = (index, key) => (event) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, [key]: event.target.value } : row)));
  const blank = Object.fromEntries(columns.map((column) => [column.key, ""]));
  if (person) blank.teacher = "";

  return (
    <div className="mb-6">
      <h3 className="mb-2 font-semibold">{section.title}</h3>
      {rows.length === 0 ? (
        <p className="mb-2 text-sm text-muted">No rows.</p>
      ) : (
        <div className="mb-2 overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-sunken text-muted">
                {columns.map((column) => (
                  <th key={column.key} className="px-3 py-3 font-semibold">
                    {column.title}
                  </th>
                ))}
                {open && (
                  <th className="w-24 px-3 py-3">
                    <span className="sr-only">Remove</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="align-top border-b border-line last:border-0">
                  {columns.map((column) => (
                    <td key={column.key} className="px-3 py-2">
                      {column.fixed ? (
                        row[column.key]
                      ) : column.key === "name" ? (
                        <PersonCell
                          label={`${section.label}, row ${index + 1}, ${column.title}`}
                          row={row}
                          teachers={teachers}
                          onChange={(next) => setRow(index, next)}
                        />
                      ) : (
                        <input
                          aria-label={`${section.label}, row ${index + 1}, ${column.title}`}
                          value={row[column.key]}
                          maxLength={300}
                          onChange={setCell(index, column.key)}
                          className={cellInput}
                        />
                      )}
                    </td>
                  ))}
                  {open && (
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Remove row ${index + 1} from ${section.label}`}
                        onClick={() => onChange(rows.filter((_, i) => i !== index))}
                        className="text-sm font-semibold text-danger-ink underline underline-offset-4"
                      >
                        Remove
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && !readOnly && (
        <button
          type="button"
          aria-label={`Add row to ${section.label}`}
          onClick={() => onChange([...rows, blank])}
          className={ghostButtonClass}
        >
          Add row
        </button>
      )}
    </div>
  );
}

const FIELDS = {
  department: { label: "Department name", max: 200 },
  university: { label: "University name", max: 200 },
  vivaCount: { label: "Viva examinees (পরীক্ষার্থী সংখ্যা)", max: 5 },
};

function Editor({ doc, teachers, readOnly, onSave, onDirty }) {
  const [form, setForm] = useState({
    university: doc.university,
    department: doc.department,
    vivaCount: doc.vivaCount,
  });
  const [sections, setSections] = useState(
    Object.fromEntries(doc.sections.map((section) => [section.key, section.rows])),
  );
  const [dirty, setDirty] = useState(false);

  function markDirty() {
    if (dirty) return;
    setDirty(true);
    onDirty(true);
  }

  function submit(event) {
    event.preventDefault();
    onSave({ ...form, sections, revision: doc.revision });
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={readOnly}>
        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          {Object.entries(FIELDS).map(([field, { label, max }]) => (
            <div key={field}>
              <label className={labelClass} htmlFor={`p-${field}`}>
                {label}
              </label>
              <input
                id={`p-${field}`}
                value={form[field]}
                maxLength={max}
                onChange={(event) => {
                  setForm({ ...form, [field]: event.target.value });
                  markDirty();
                }}
                className={inputClass}
              />
            </div>
          ))}
        </div>
        {doc.sections.map((section) => (
          <SectionTable
            key={section.key}
            section={section}
            teachers={teachers}
            rows={sections[section.key]}
            readOnly={readOnly}
            onChange={(rows) => {
              setSections({ ...sections, [section.key]: rows });
              markDirty();
            }}
          />
        ))}
        {!readOnly && (
          <button type="submit" disabled={!dirty} className={primaryButtonClass}>
            Save changes
          </button>
        )}
      </fieldset>
    </form>
  );
}

const ASK = {
  regenerate: {
    title: "Generate again from the current assignments?",
    note: "People, exams and courses are read again. What you typed and saved stays, unless that person or course is no longer assigned.",
    button: "Generate again",
  },
  publish: {
    title: "Send the কার্যবিবরণী?",
    note: "Only these teachers will be notified and can open it. After sending it cannot be changed. A correction becomes a new version.",
    button: "Send now",
  },
};

// Three views of one document: "generate" to prepare it, "preview", and "send".
export default function ProceedingsPanel({ committee, view }) {
  const canEdit = committee.permissions.isCommitteeChairman && committee.status !== "inactive";
  const base = `/api/committees/${committee._id}/proceedings`;
  const [{ data, teachers }, setLoaded] = useState({ data: null, teachers: [] });
  const [semester, setSemester] = useState(committee.semester);
  const [viewing, setViewing] = useState(null);
  const [asking, setAsking] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(base);
      setLoaded(res.data);
    } catch (err) {
      setError(serverError(err, "Could not load the document"));
    }
  }, [base]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(request, message) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await request();
      setLoaded(res.data);
      setDirty(false);
      setNotice(message);
    } catch (err) {
      setError(serverError(err, "That did not work"));
    } finally {
      setAsking(null);
      setBusy(false);
    }
  }

  if (!data) return error ? <ErrorBanner>{error}</ErrorBanner> : <Loading>Loading…</Loading>;
  const { current, published, progress } = data.find((row) => row.semester === semester);
  const generate = () => run(() => api.post(base, { semester }), "Document generated. Check it below.");
  const step = (name, message) =>
    run(() => api.post(`${base}/${current._id}/${name}`, { revision: current.revision }), message);

  return (
    <div>
      <div role="group" aria-label="Semester" className="mb-6 flex flex-wrap gap-2">
        {data.map((row) => (
          <button
            key={row.semester}
            type="button"
            aria-pressed={row.semester === semester}
            // Unsaved typing would be lost by leaving the semester.
            disabled={busy || (dirty && row.semester !== semester)}
            onClick={() => {
              setSemester(row.semester);
              setError("");
              setNotice("");
            }}
            className={segmentClass(row.semester === semester)}
          >
            Semester {row.semester}
          </button>
        ))}
      </div>
      <ErrorBanner>{error}</ErrorBanner>
      <Notice>{notice}</Notice>

      {!canEdit && published.length === 0 && (
        <EmptyNote>
          {progress === "not started"
            ? "The কার্যবিবরণী has not been generated yet."
            : "The কার্যবিবরণী is being prepared."}
        </EmptyNote>
      )}

      {canEdit && !current && view !== "generate" && (
        <EmptyNote>
          {published.length > 0
            ? "There is no draft in progress for this semester."
            : "The কার্যবিবরণী has not been generated yet."}
        </EmptyNote>
      )}

      {canEdit && !current && view === "generate" && (
        <Card className="mb-6">
          <button type="button" onClick={generate} disabled={busy} className={primaryButtonClass}>
            {busy ? "Generating…" : published.length > 0 ? "Generate new version" : "Generate কার্যবিবরণী"}
          </button>
        </Card>
      )}

      {canEdit && current && (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-bold">কার্যবিবরণী</h2>
            <Badge tone={TONES[current.status]}>{STATUS[current.status]}</Badge>
            <div className="ml-auto flex flex-wrap gap-2">
              {view === "generate" && (
                <button
                  type="button"
                  onClick={() => setAsking("regenerate")}
                  disabled={busy}
                  className={ghostButtonClass}
                >
                  Generate again
                </button>
              )}
              {view === "send" &&
                (current.status === "draft" ? (
                  <button
                    type="button"
                    onClick={() => step("verify", "Finalized.")}
                    disabled={busy || dirty || current.problems.length > 0}
                    className={primaryButtonClass}
                  >
                    Finalize
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAsking("publish")}
                    disabled={busy || dirty || current.problems.length > 0}
                    className={primaryButtonClass}
                  >
                    Send
                  </button>
                ))}
            </div>
          </div>

          {view !== "preview" && current.problems.length > 0 && (
            <Warning>
              <h3 className="mb-1.5 font-semibold">
                Finish these before {current.status === "draft" ? "finalizing" : "sending"}
              </h3>
              <ul className="list-disc pl-5">
                {current.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </Warning>
          )}
          {dirty && <Warning>You have unsaved changes.</Warning>}

          {view === "send" && (
            <Section title="Will be sent to" count={current.recipients.length}>
              <p className="text-sm">{current.recipients.map((row) => row.name).join(", ") || "Nobody yet"}</p>
            </Section>
          )}
          {/* Hidden, not removed, so unsaved typing survives a look at another view. */}
          <div hidden={view !== "generate"}>
            <Editor
              key={`${current._id}-${current.revision}`}
              doc={current}
              teachers={teachers}
              readOnly={busy}
              onDirty={setDirty}
              onSave={(body) => run(() => api.put(`${base}/${current._id}`, body), "Saved.")}
            />
          </div>
          {view === "preview" && (
            <PdfViewer
              path={`/api/proceedings/${current._id}/pdf`}
              revision={current.revision}
              filename={`proceedings-batch-${committee.session?.batch}-semester-${semester}-draft.pdf`}
            />
          )}
        </>
      )}

      {view !== "generate" && published.length > 0 && (
        <Section title="Sent" count={published.length}>
          {published.map((row) => (
            <Card key={row._id} className="mb-2 flex items-center justify-between gap-3">
              <span>
                Version {row.version} · {formatDate(row.publishedAt)}
              </span>
              <button type="button" onClick={() => setViewing(row)} className={ghostButtonClass}>
                View PDF
              </button>
            </Card>
          ))}
        </Section>
      )}

      {viewing && (
        <Modal wide title={`কার্যবিবরণী, version ${viewing.version}`} onClose={() => setViewing(null)}>
          <PdfViewer
            path={`/api/proceedings/${viewing._id}/pdf`}
            filename={`proceedings-batch-${viewing.batch}-semester-${viewing.semester}-v${viewing.version}.pdf`}
          />
        </Modal>
      )}
      {asking && (
        <ConfirmDialog
          title={ASK[asking].title}
          confirmLabel={ASK[asking].button}
          busy={busy}
          onConfirm={
            asking === "publish" ? () => step("publish", "Sent. Every teacher named in it was notified.") : generate
          }
          onClose={() => setAsking(null)}
        >
          <p>{ASK[asking].note}</p>
          {asking === "publish" && (
            <p className="mt-3 text-sm text-ink">{current.recipients.map((row) => row.name).join(", ")}</p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
