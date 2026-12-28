import { useEffect, useState } from "react";

import api from "../../api/client.js";
import {
  Card,
  DetailRow,
  EmptyNote,
  ErrorBanner,
  Field,
  Loading,
  PageIntro,
  Section,
  formatDate,
  inputClass,
  primaryButtonClass,
  serverError,
} from "../ui/index.jsx";
import PasswordDialog from "./PasswordDialog.jsx";

export default function ChairmanPanel() {
  const [current, setCurrent] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newId, setNewId] = useState("");
  const [showChange, setShowChange] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [cRes, tRes] = await Promise.all([
        api.get("/api/admin/chairmen/current"),
        api.get("/api/admin/teachers", { params: { status: "active" } }),
      ]);
      setCurrent(cRes.data?.data || null);
      setTeachers(tRes.data.teachers || []);
      const cid = cRes.data?.data?.teacher?.id;
      if (cid) sessionStorage.setItem("chairmanTeacherId", cid);
    } catch (err) {
      setError(serverError(err, "Failed to load chairman"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const candidates = teachers.filter((t) => t.id !== current?.teacher?.id);
  const selectedTeacher = teachers.find((t) => t.id === newId);

  return (
    <div>
      <PageIntro>The teacher who manages the department. Only one teacher holds this role at a time.</PageIntro>
      <ErrorBanner>{error}</ErrorBanner>

      {loading ? (
        <Loading>Loading chairman…</Loading>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Section title="Current chairman">
            {current ? (
              <Card>
                <DetailRow label="Name" value={current.teacher.name} />
                <DetailRow label="Email" value={current.teacher.email} />
                {current.teacher.phone && <DetailRow label="Phone" value={current.teacher.phone} />}
                {current.startDate && <DetailRow label="In role since" value={formatDate(current.startDate)} />}
              </Card>
            ) : (
              <EmptyNote>No active chairman. Choose one here.</EmptyNote>
            )}
          </Section>

          <Section title="Change chairman">
            <Card className="py-4">
              <Field id="new-chairman" label="New chairman" required>
                <select
                  id="new-chairman"
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select a teacher…</option>
                  {candidates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {t.email}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                type="button"
                onClick={() => setShowChange(true)}
                disabled={!newId}
                className={primaryButtonClass}
              >
                Change chairman
              </button>
            </Card>
          </Section>
        </div>
      )}

      {showChange && selectedTeacher && (
        <PasswordDialog
          title="Change chairman?"
          note={`${selectedTeacher.name} (${selectedTeacher.email}) will become the Department Chairman${
            current ? `, and ${current.teacher.name} will no longer have this role` : ""
          }.`}
          confirmLabel="Change chairman"
          failed="Failed to change chairman"
          action={() => api.post("/api/admin/chairmen/change", { newTeacherId: selectedTeacher.id })}
          onClose={() => setShowChange(false)}
          onDone={() => {
            sessionStorage.setItem("chairmanTeacherId", selectedTeacher.id);
            setNewId("");
            setShowChange(false);
            load();
          }}
          onError={setError}
        />
      )}
    </div>
  );
}
