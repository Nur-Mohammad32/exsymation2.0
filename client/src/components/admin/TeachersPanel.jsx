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
  dangerGhostButtonClass,
  ghostButtonClass,
  inputClass,
  primaryButtonClass,
  serverError,
} from "../ui/index.jsx";
import PasswordDialog from "./PasswordDialog.jsx";

// Backend list returns id + name/email/phone/status (no createdAt),
// so ObjectId order is used as the joining-date proxy:
// older ObjectId => joined earlier => appears first. Chairman (when known) stays on top.
function sortTeachers(teachers, chairmanId) {
  return [...teachers].sort((a, b) => {
    const aChair = chairmanId && a.id === chairmanId;
    const bChair = chairmanId && b.id === chairmanId;
    if (aChair && !bChair) return -1;
    if (bChair && !aChair) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });
}

export default function TeachersPanel() {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [chairmanId, setChairmanId] = useState(() => sessionStorage.getItem("chairmanTeacherId") || null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [tRes, cRes] = await Promise.all([
        api.get("/api/admin/teachers", { params: { status: "active" } }),
        api.get("/api/admin/chairmen/current"),
      ]);
      const cid = cRes.data?.data?.teacher?.id || null;
      if (cid) {
        sessionStorage.setItem("chairmanTeacherId", cid);
        setChairmanId(cid);
      }
      let list = tRes.data.teachers || [];
      // Guarantee the chairman is on top even if missing from the active list.
      const chairTeacher = cRes.data?.data?.teacher;
      if (chairTeacher && !list.some((t) => t.id === chairTeacher.id)) {
        list = [chairTeacher, ...list];
      }
      setTeachers(sortTeachers(list, cid));
    } catch (err) {
      setError(serverError(err, "Failed to load teachers"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Backend has no hard-delete (deactivate only by design) and no
  // password-verify endpoint — deletion runs only after re-verifying the
  // admin password via PasswordDialog.
  function handleDeleted(id) {
    setTeachers((prev) => prev.filter((t) => t.id !== id));
  }

  async function handleCopyEmail(id, email) {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = email;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((current) => (current === id ? null : current));
    }, 1500);
  }

  const columns = [
    {
      key: "name",
      title: "Name",
      sort: (row) => row.name,
      render: (row) => (
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          {row.name}
          {chairmanId && row.id === chairmanId && <Badge tone="info">Department Chairman</Badge>}
        </span>
      ),
    },
    {
      key: "email",
      title: "Email",
      sort: (row) => row.email,
      render: (row) => <span className="break-all">{row.email}</span>,
    },
    { key: "phone", title: "Phone", render: (row) => row.phone || "—" },
    {
      key: "actions",
      title: "Actions",
      hideTitle: true,
      align: "right",
      render: (row) => (
        <div className="flex flex-wrap gap-2 md:justify-end">
          <button type="button" onClick={() => handleCopyEmail(row.id, row.email)} className={ghostButtonClass}>
            {copiedId === row.id ? "Copied" : "Copy email"}
          </button>
          <button
            type="button"
            onClick={() => setPendingDelete({ id: row.id, name: row.name })}
            className={dangerGhostButtonClass}
          >
            Deactivate
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageIntro
        action={
          <button type="button" onClick={() => setShowCreate(true)} className={primaryButtonClass}>
            <Icon name="plus" />
            Create teacher profile
          </button>
        }
      >
        Teachers with an active account. Each one signs in with the email shown here.
      </PageIntro>

      <ErrorBanner>{error}</ErrorBanner>

      {loading ? (
        <Loading>Loading teachers…</Loading>
      ) : (
        <DataTable
          label="Teachers"
          columns={columns}
          rows={teachers}
          rowKey={(row) => row.id}
          empty="No teachers yet. Create the first teacher profile."
          searchLabel="Search by name, email or phone"
          searchText={(row) => `${row.name} ${row.email} ${row.phone || ""}`}
        />
      )}

      {showCreate && <CreateTeacherModal onClose={() => setShowCreate(false)} onCreated={load} />}

      {pendingDelete && (
        <PasswordDialog
          danger
          title="Deactivate this teacher?"
          note={`${pendingDelete.name} will be signed out everywhere and can no longer sign in. Their past records are kept.`}
          confirmLabel="Deactivate"
          failed="Failed to deactivate the teacher"
          action={() => api.patch(`/api/admin/teachers/${pendingDelete.id}/deactivate`)}
          onClose={() => setPendingDelete(null)}
          onDone={() => {
            handleDeleted(pendingDelete.id);
            setPendingDelete(null);
          }}
          onError={setError}
        />
      )}
    </div>
  );
}

function CreateTeacherModal({ onClose, onCreated }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Enter the teacher's name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (tempPassword.length < 8) {
      setError("Temporary password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/api/admin/teachers", {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        tempPassword,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(serverError(err, "Failed to create teacher"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Create teacher profile"
      subtitle="The teacher must change this password on first sign in."
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate>
        <Field id="t-name" label="Name" required>
          <input
            id="t-name"
            type="text"
            placeholder="Full name"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field id="t-email" label="Email" required>
          <input
            id="t-email"
            type="email"
            placeholder="name@university.edu"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field id="t-phone" label="Phone">
          <input
            id="t-phone"
            type="text"
            placeholder="Phone number"
            autoComplete="off"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field id="t-pass" label="Temporary password" required hint="At least 8 characters. Give it to the teacher.">
          <input
            id="t-pass"
            type="text"
            placeholder="Temporary password"
            autoComplete="off"
            aria-describedby="t-pass-hint"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <ErrorBanner>{error}</ErrorBanner>
        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Creating…" : "Create teacher"}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}
