import { useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  DataTable,
  DialogActions,
  ErrorBanner,
  Field,
  Icon,
  Loading,
  Modal,
  PageIntro,
  inputClass,
  primaryButtonClass,
  serverError,
  statusTone,
} from "../ui/index.jsx";

const COLUMNS = [
  { key: "session", title: "Session", sort: (row) => row.session, render: (row) => <strong>{row.session}</strong> },
  { key: "batch", title: "Batch", sort: (row) => row.batch, render: (row) => row.batch },
  {
    key: "semester",
    title: "Current semester",
    sort: (row) => row.current_semester,
    render: (row) => row.current_semester,
  },
  { key: "students", title: "Students", sort: (row) => row.student_number, render: (row) => row.student_number },
  {
    key: "status",
    title: "Status",
    sort: (row) => row.status,
    render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
  },
];

export default function BatchesPanel() {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/admin/batches");
      setBatches(data.batches || []);
    } catch (err) {
      setError(serverError(err, "Failed to load batches"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <PageIntro
        action={
          <button type="button" onClick={() => setShowCreate(true)} className={primaryButtonClass}>
            <Icon name="plus" />
            Create batch
          </button>
        }
      >
        Student batches, the semester each one is in, and how many students it has.
      </PageIntro>

      <ErrorBanner>{error}</ErrorBanner>

      {loading ? (
        <Loading>Loading batches…</Loading>
      ) : (
        <DataTable
          label="Batches"
          columns={COLUMNS}
          rows={batches}
          rowKey={(row) => row.id}
          empty="No batches yet. Create the first one."
          searchLabel="Search by session or batch"
          searchText={(row) => `${row.session} ${row.batch}`}
        />
      )}

      {showCreate && <CreateBatchModal onClose={() => setShowCreate(false)} onCreated={load} onError={setError} />}
    </div>
  );
}

// POST /api/admin/batches — all backend fields:
// session*, batch*, student_number*, current_semester (1-10, default 1), status (default active).
function CreateBatchModal({ onClose, onCreated, onError }) {
  const [session, setSession] = useState("");
  const [batch, setBatch] = useState("");
  const [studentNumber, setStudentNumber] = useState("");
  const [currentSemester, setCurrentSemester] = useState(1);
  const [status, setStatus] = useState("active");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!session.trim()) {
      setError("Enter the session.");
      return;
    }
    if (!batch.trim()) {
      setError("Enter the batch.");
      return;
    }
    const num = Number(studentNumber);
    if (!Number.isInteger(num) || num < 0) {
      setError("Student number must be a whole number of 0 or more.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/api/admin/batches", {
        session: session.trim(),
        batch: batch.trim(),
        student_number: num,
        current_semester: Number(currentSemester),
        status,
      });
      onCreated();
      onClose();
    } catch (err) {
      const msg = serverError(err, "Failed to create batch");
      setError(msg);
      if (err.response?.status === 409) onError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Create batch" subtitle="Adds a new session batch." onClose={onClose}>
      <form onSubmit={onSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="b-session" label="Session" required className="">
            <input
              id="b-session"
              type="text"
              placeholder="2023-24"
              autoComplete="off"
              value={session}
              onChange={(e) => setSession(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field id="b-batch" label="Batch" required className="">
            <input
              id="b-batch"
              type="text"
              placeholder="52"
              autoComplete="off"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field id="b-num" label="Number of students" required className="">
            <input
              id="b-num"
              type="number"
              min="0"
              step="1"
              placeholder="60"
              autoComplete="off"
              value={studentNumber}
              onChange={(e) => setStudentNumber(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field id="b-sem" label="Current semester" required className="">
            <select
              id="b-sem"
              value={currentSemester}
              onChange={(e) => setCurrentSemester(e.target.value)}
              className={inputClass}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field id="b-status" label="Status" required>
            <select id="b-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
        </div>
        <ErrorBanner>{error}</ErrorBanner>
        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Creating…" : "Create batch"}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}
