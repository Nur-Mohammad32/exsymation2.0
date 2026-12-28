import { useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  DetailRow,
  DialogActions,
  Drawer,
  ErrorBanner,
  Field,
  Icon,
  Loading,
  Modal,
  PageIntro,
  Section,
  dangerGhostButtonClass,
  formatDate,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  serverError,
  statusTone,
  toDateInput,
} from "../ui/index.jsx";
import { START_SEMESTERS, startOfTerm, termLabel } from "./semesterTerms.js";

const STATUS_ACTIONS = {
  active: [
    { status: "completed", label: "Mark completed" },
    { status: "inactive", label: "Deactivate" },
  ],
  completed: [
    { status: "active", label: "Reopen" },
    { status: "inactive", label: "Deactivate" },
  ],
  inactive: [{ status: "active", label: "Reopen" }],
};

const STATUS_NOTES = {
  active: "The committee will be open again and its chairman can manage the examination.",
  completed: "The examination work is finished. The committee becomes read-only and its records are kept.",
  inactive: "The committee will be marked inactive. Historical data is preserved and the record is not deleted.",
};

function teacherName(value) {
  if (!value) return "—";
  return value.name || "—";
}

function teacherId(value) {
  if (!value) return "";
  return String(value._id || value);
}

function todayInput() {
  return toDateInput(new Date());
}

function plusDaysInput(days) {
  return toDateInput(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

export default function CommitteesPanel() {
  const [committees, setCommittees] = useState([]);
  const [batches, setBatches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ session: "", semester: "", status: "" });
  const [form, setForm] = useState(null);
  const [viewing, setViewing] = useState(null);
  // { committee, status } while the chairman confirms a status change.
  const [pendingStatus, setPendingStatus] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");

  async function loadCommittees(activeFilters = filters) {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (activeFilters.session) params.session = activeFilters.session;
      if (activeFilters.semester) params.semester = activeFilters.semester;
      if (activeFilters.status) params.status = activeFilters.status;
      const { data } = await api.get("/api/committees", { params });
      setCommittees(data.data || []);
    } catch (err) {
      setError(serverError(err, "Failed to load committees"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [batchesRes, teachersRes] = await Promise.all([
          api.get("/api/chairman/batches"),
          api.get("/api/chairman/teachers", { params: { status: "active" } }),
        ]);
        if (cancelled) return;
        setBatches(batchesRes.data?.batches || []);
        setTeachers(teachersRes.data?.teachers || []);
      } catch (err) {
        if (!cancelled) setError(serverError(err, "Failed to load reference data"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    loadCommittees(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  function updateFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function askStatus(committee, status) {
    setStatusError("");
    setPendingStatus({ committee, status });
  }

  async function confirmStatus() {
    if (!pendingStatus) return;
    setSavingStatus(true);
    setStatusError("");
    try {
      await api.patch(`/api/committees/${pendingStatus.committee._id}/status`, {
        status: pendingStatus.status,
      });
      setPendingStatus(null);
      setViewing(null);
      await loadCommittees();
    } catch (err) {
      setStatusError(serverError(err, "Failed to change the committee status"));
    } finally {
      setSavingStatus(false);
    }
  }

  const pendingAction =
    pendingStatus &&
    STATUS_ACTIONS[pendingStatus.committee.status].find((action) => action.status === pendingStatus.status);

  async function afterSave() {
    setForm(null);
    setViewing(null);
    await loadCommittees();
  }

  const columns = [
    {
      key: "committee",
      title: "Committee",
      sort: (row) => `${row.session?.session} ${row.session?.batch} ${row.semester}`,
      render: (row) => (
        <>
          <span className="block font-semibold">
            {row.session?.session || "Session"} · {row.session?.batch || "Batch"}
          </span>
          <span className="text-muted">{termLabel(row.semester)}</span>
        </>
      ),
    },
    {
      key: "chairman",
      title: "Chairman",
      sort: (row) => teacherName(row.chairman),
      render: (row) => teacherName(row.chairman),
    },
    {
      key: "members",
      title: "Members",
      render: (row) => (
        <>
          {teacherName(row.member1)}, {teacherName(row.member2)}
          {row.external?.name && <span className="block text-muted">External: {row.external.name}</span>}
        </>
      ),
    },
    {
      key: "duration",
      title: "Duration",
      sort: (row) => row.start,
      render: (row) => `${formatDate(row.start)} – ${formatDate(row.end)}`,
    },
    {
      key: "status",
      title: "Status",
      sort: (row) => row.status,
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
    },
    {
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <div className="flex gap-2 md:justify-end">
          <button type="button" onClick={() => setViewing(row)} className={ghostButtonClass}>
            View
          </button>
          {row.status === "active" && (
            <button
              type="button"
              onClick={() => setForm({ mode: "edit", committee: row })}
              className={ghostButtonClass}
            >
              Edit
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageIntro
        action={
          <button
            type="button"
            onClick={() => setForm({ mode: "create", committee: null })}
            className={primaryButtonClass}
          >
            <Icon name="plus" />
            Create committee
          </button>
        }
      >
        Create exam committees, change their members, and close them when the work is done.
      </PageIntro>

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div>
          <label className={labelClass} htmlFor="filter-session">
            Session
          </label>
          <select
            id="filter-session"
            value={filters.session}
            onChange={(event) => updateFilter("session", event.target.value)}
            className={inputClass}
          >
            <option value="">All sessions</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.session} · {batch.batch}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="filter-semester">
            Semester
          </label>
          <select
            id="filter-semester"
            value={filters.semester}
            onChange={(event) => updateFilter("semester", event.target.value)}
            className={inputClass}
          >
            <option value="">All semester terms</option>
            {START_SEMESTERS.map((semester) => (
              <option key={semester} value={semester}>
                Semester {semester} &amp; {semester + 1}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="filter-status">
            Status
          </label>
          <select
            id="filter-status"
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
            className={inputClass}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      <ErrorBanner>{error}</ErrorBanner>

      {loading ? (
        <Loading>Loading committees…</Loading>
      ) : (
        <DataTable
          label="Exam committees"
          columns={columns}
          rows={committees}
          rowKey={(row) => row._id}
          empty="No committees match the current filters."
        />
      )}

      {viewing && (
        <CommitteeDetail
          committee={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => setForm({ mode: "edit", committee: viewing })}
          onStatus={(status) => askStatus(viewing, status)}
        />
      )}

      {form && (
        <CommitteeForm
          mode={form.mode}
          committee={form.committee}
          batches={batches}
          teachers={teachers}
          onClose={() => setForm(null)}
          onSaved={afterSave}
        />
      )}

      {pendingStatus && (
        <ConfirmDialog
          title={`${pendingAction.label}?`}
          subtitle={`${pendingStatus.committee.session?.session || "Session"} · ${
            pendingStatus.committee.session?.batch || "Batch"
          } · ${termLabel(pendingStatus.committee.semester)}`}
          danger={pendingStatus.status === "inactive"}
          confirmLabel={pendingAction.label}
          busyLabel="Saving…"
          busy={savingStatus}
          error={statusError}
          onConfirm={confirmStatus}
          onClose={() => setPendingStatus(null)}
        >
          {STATUS_NOTES[pendingStatus.status]}
        </ConfirmDialog>
      )}
    </div>
  );
}

function CommitteeDetail({ committee, onClose, onEdit, onStatus }) {
  return (
    <Drawer
      title={`${committee.session?.session || "Session"} · ${committee.session?.batch || "Batch"}`}
      subtitle={termLabel(committee.semester)}
      onClose={onClose}
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(committee.status)}>{committee.status}</Badge>
        {committee.status === "active" && (
          <button type="button" onClick={onEdit} className={ghostButtonClass}>
            Edit
          </button>
        )}
        {(STATUS_ACTIONS[committee.status] || []).map((action) => (
          <button
            key={action.status}
            type="button"
            onClick={() => onStatus(action.status)}
            className={action.status === "inactive" ? dangerGhostButtonClass : ghostButtonClass}
          >
            {action.label}
          </button>
        ))}
      </div>

      <Section title="Committee">
        <DetailRow label="Session" value={committee.session?.session} />
        <DetailRow label="Batch" value={committee.session?.batch} />
        <DetailRow label="Semester term" value={termLabel(committee.semester)} />
        <DetailRow label="Start" value={formatDate(committee.start)} />
        <DetailRow label="End" value={formatDate(committee.end)} />
        <DetailRow label="Status" value={committee.status} />
      </Section>

      <Section title="Members">
        <DetailRow label="Chairman" value={teacherName(committee.chairman)} />
        <DetailRow label="Member 1" value={teacherName(committee.member1)} />
        <DetailRow label="Member 2" value={teacherName(committee.member2)} />
        <DetailRow label="Tabulator 1" value={teacherName(committee.tabulator1)} />
        <DetailRow label="Tabulator 2" value={teacherName(committee.tabulator2)} />
      </Section>

      {committee.external?.name && (
        <Section title="External member">
          <DetailRow label="Name" value={committee.external.name} />
          <DetailRow label="Institution" value={committee.external.institution || "—"} />
          <DetailRow label="Phone" value={committee.external.phone || "—"} />
        </Section>
      )}
    </Drawer>
  );
}

function CommitteeForm({ mode, committee, batches, teachers, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const initialChairman = isEdit ? teacherId(committee.chairman) : "";

  const [session, setSession] = useState(isEdit ? teacherId(committee.session) : "");
  const [chairman, setChairman] = useState(initialChairman);
  const [eligibleChairmen, setEligibleChairmen] = useState([]);
  const [chairmenLoading, setChairmenLoading] = useState(false);
  // Teachers who are not on another active committee. null until loaded.
  const [freeIds, setFreeIds] = useState(null);
  const [semester, setSemester] = useState(isEdit ? (startOfTerm(committee.semester) ?? 1) : 1);
  const [start, setStart] = useState(isEdit ? toDateInput(committee.start) : todayInput());
  const [end, setEnd] = useState(isEdit ? toDateInput(committee.end) : plusDaysInput(30));
  const [member1, setMember1] = useState(isEdit ? teacherId(committee.member1) : "");
  const [member2, setMember2] = useState(isEdit ? teacherId(committee.member2) : "");
  const [externalName, setExternalName] = useState(isEdit ? committee.external?.name || "" : "");
  const [externalInstitution, setExternalInstitution] = useState(isEdit ? committee.external?.institution || "" : "");
  const [externalPhone, setExternalPhone] = useState(isEdit ? committee.external?.phone || "" : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session) {
      setEligibleChairmen([]);
      return undefined;
    }
    let cancelled = false;
    setChairmenLoading(true);
    const params = { session, ...(isEdit ? { committee: committee._id } : {}) };
    Promise.all([
      api.get("/api/committees/eligible-chairmen", { params }),
      api.get("/api/chairman/committees/eligible-teachers", { params }),
    ])
      .then(([{ data }, free]) => {
        if (cancelled) return;
        setFreeIds(new Set((free.data?.eligible || []).map((teacher) => teacher.id)));
        const list = data?.eligible || [];
        setEligibleChairmen(list);
        setChairman((current) => {
          if (isEdit && current && current === initialChairman) return current;
          return list.some((teacher) => teacher.id === current) ? current : "";
        });
      })
      .catch(() => {
        if (!cancelled) setEligibleChairmen([]);
      })
      .finally(() => {
        if (!cancelled) setChairmenLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, isEdit, initialChairman, committee]);

  const chairmanOptions = eligibleChairmen.map((teacher) => ({
    id: teacher.id,
    label: `${teacher.name} — ${teacher.email}`,
    disabled: false,
  }));
  if (isEdit && chairman && !eligibleChairmen.some((teacher) => teacher.id === chairman)) {
    chairmanOptions.unshift({
      id: chairman,
      label: `${teacherName(teachers.find((t) => t.id === chairman))} — current chairman`,
      disabled: false,
    });
  }

  // Keep whoever is selected now, so an older committee still shows its members.
  const candidates = teachers.filter(
    (teacher) =>
      teacher.id !== chairman &&
      (!freeIds || freeIds.has(teacher.id) || teacher.id === member1 || teacher.id === member2),
  );

  function optionsFor(excludeIds) {
    return candidates.filter((teacher) => !excludeIds.includes(teacher.id));
  }

  function validate() {
    if (!session) return "Select a session/batch.";
    if (chairmenLoading) return "Loading eligible chairmen…";
    if (!chairman) return "Select an eligible Exam Committee Chairman.";
    if (!eligibleChairmen.some((teacher) => teacher.id === chairman) && !(isEdit && chairman === initialChairman)) {
      return "The selected teacher is not eligible to chair a committee for this batch.";
    }
    if (!START_SEMESTERS.includes(Number(semester))) {
      return "Select a semester term: 1 & 2, 3 & 4, 5 & 6, 7 & 8, or 9 & 10.";
    }
    if (!start || !end) return "Select the committee start and end dates.";
    if (start > end) return "End date cannot be before the start date.";
    if (!member1 || !member2) return "Select both committee members.";
    if (!externalName.trim()) return "Enter the external member's name.";
    if (member1 === member2) return "Committee members must be different teachers.";
    const selected = [chairman, member1, member2].filter(Boolean);
    if (new Set(selected).size !== selected.length) {
      return "Each committee slot must be a different teacher.";
    }
    return "";
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    const message = validate();
    if (message) {
      setError(message);
      return;
    }

    const payload = {
      chairman,
      member1,
      member2,
      session,
      semester: Number(semester),
      start: new Date(`${start}T00:00:00`).toISOString(),
      end: new Date(`${end}T23:59:59.999`).toISOString(),
      external: {
        name: externalName.trim(),
        ...(externalInstitution.trim() ? { institution: externalInstitution.trim() } : {}),
        ...(externalPhone.trim() ? { phone: externalPhone.trim() } : {}),
      },
    };
    setBusy(true);
    try {
      if (isEdit) {
        await api.patch(`/api/committees/${committee._id}`, payload);
      } else {
        await api.post("/api/committees", payload);
      }
      onSaved();
    } catch (err) {
      setError(serverError(err, `Failed to ${isEdit ? "update" : "create"} committee`));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      wide
      title={isEdit ? "Edit exam committee" : "Create exam committee"}
      subtitle={isEdit ? "Update the committee members or schedule." : "Appoint members and define the committee term."}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cm-session" label="Session / batch" required className="">
            <select
              id="cm-session"
              value={session}
              onChange={(event) => setSession(event.target.value)}
              className={inputClass}
              required
            >
              <option value="">Select session…</option>
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.session} · {batch.batch}
                </option>
              ))}
            </select>
          </Field>
          <Field id="cm-semester" label="Semester term" required className="">
            <select
              id="cm-semester"
              value={semester}
              onChange={(event) => setSemester(event.target.value)}
              className={inputClass}
            >
              {START_SEMESTERS.map((value) => (
                <option key={value} value={value}>
                  Semester {value} &amp; {value + 1}
                </option>
              ))}
            </select>
          </Field>
          <Field id="cm-start" label="Start date" required className="">
            <input
              id="cm-start"
              type="date"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              className={inputClass}
              required
            />
          </Field>
          <Field id="cm-end" label="End date" required className="">
            <input
              id="cm-end"
              type="date"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              className={inputClass}
              required
            />
          </Field>
        </div>

        <div className="mt-4">
          <label className={labelClass} htmlFor="cm-chairman">
            Exam Committee Chairman
            <span className="text-danger-ink" title="Required">
              {" "}
              *
            </span>
          </label>
          <select
            id="cm-chairman"
            value={chairman}
            onChange={(event) => setChairman(event.target.value)}
            className={inputClass}
            required
            disabled={chairmenLoading}
          >
            <option value="">
              {chairmenLoading
                ? "Loading eligible teachers…"
                : session
                  ? "Select an eligible teacher…"
                  : "Select the session / batch first"}
            </option>
            {chairmanOptions.map((option) => (
              <option key={option.id} value={option.id} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-muted">
            Only eligible teachers are listed. A teacher can chair a batch only once and can be on only one active
            committee at a time, and each committee serves a fixed two-semester term (Semester {semester} &amp;{" "}
            {Number(semester) + 1}).
          </p>
          {!chairmenLoading && session && eligibleChairmen.length === 0 && (
            <p className="mt-2 text-sm text-warning-ink">
              No eligible chairman remains. Every active teacher has already chaired this batch or is on another active
              committee.
            </p>
          )}
        </div>

        <h3 className="mb-3 mt-6 border-t border-line pt-5 text-base font-bold">Teacher members</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cm-member1" label="Member 1" required className="">
            <select
              id="cm-member1"
              value={member1}
              onChange={(event) => setMember1(event.target.value)}
              className={inputClass}
              required
            >
              <option value="">Select teacher…</option>
              {optionsFor([member2]).map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name} — {teacher.email}
                </option>
              ))}
            </select>
          </Field>
          <Field id="cm-member2" label="Member 2" required className="">
            <select
              id="cm-member2"
              value={member2}
              onChange={(event) => setMember2(event.target.value)}
              className={inputClass}
              required
            >
              <option value="">Select teacher…</option>
              {optionsFor([member1]).map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name} — {teacher.email}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <h3 className="mb-3 mt-6 border-t border-line pt-5 text-base font-bold">External member</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="cm-ext-name" label="Name" required className="">
            <input
              id="cm-ext-name"
              type="text"
              value={externalName}
              onChange={(event) => setExternalName(event.target.value)}
              className={inputClass}
              placeholder="External member name"
            />
          </Field>
          <Field id="cm-ext-inst" label="Institution" className="">
            <input
              id="cm-ext-inst"
              type="text"
              value={externalInstitution}
              onChange={(event) => setExternalInstitution(event.target.value)}
              className={inputClass}
              placeholder="Institution"
            />
          </Field>
          <Field id="cm-ext-phone" label="Phone" className="">
            <input
              id="cm-ext-phone"
              type="text"
              value={externalPhone}
              onChange={(event) => setExternalPhone(event.target.value)}
              className={inputClass}
              placeholder="Phone number"
            />
          </Field>
        </div>

        <div className="mt-5">
          <ErrorBanner>{error}</ErrorBanner>
        </div>

        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Saving…" : isEdit ? "Save changes" : "Create committee"}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}
