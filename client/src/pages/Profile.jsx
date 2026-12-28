import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  Badge,
  Card,
  ConfirmDialog,
  DetailRow,
  ErrorBanner,
  Field,
  Loading,
  Notice,
  Section,
  dangerGhostButtonClass,
  ghostButtonClass,
  inputClass,
  primaryButtonClass,
  serverError,
} from "../components/ui/index.jsx";

const ROLE_LABELS = {
  teacher: "Teacher",
  chairman: "Department Chairman",
  "committee-chairman": "Exam Committee Chairman",
  committee: "Exam committee",
  examiner: "Examiner",
  invigilator: "Invigilator",
};

export default function Profile() {
  const { refreshUser, logoutAll } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    api
      .get("/api/me/profile")
      .then(({ data }) => setProfile(data.data))
      .catch((err) => setError(serverError(err, "Could not load your profile")));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.patch("/api/me/profile", form);
      setProfile(data.data);
      setForm(null);
      setNotice("Profile updated.");
      // The name in the header comes from the session. The profile itself is already saved.
      await refreshUser().catch(() => {});
    } catch (err) {
      setError(serverError(err, "Could not update your profile"));
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return error ? <ErrorBanner>{error}</ErrorBanner> : <Loading>Loading your profile…</Loading>;

  return (
    <div className="max-w-2xl">
      <ErrorBanner>{error}</ErrorBanner>
      <Notice>{notice}</Notice>
      <Card className="mb-6">
        {form ? (
          <form onSubmit={submit} className="py-2">
            <Field id="profile-name" label="Name" required>
              <input
                id="profile-name"
                required
                maxLength={120}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className={inputClass}
              />
            </Field>
            <Field id="profile-name-bn" label="Name in Bangla" hint="Printed on your bill.">
              <input
                id="profile-name-bn"
                maxLength={120}
                value={form.nameBangla}
                onChange={(event) => setForm({ ...form, nameBangla: event.target.value })}
                className={inputClass}
              />
            </Field>
            <Field
              id="profile-designation"
              label="Designation and full address (পদবী ও পূর্ণ ঠিকানা)"
              hint="Printed on your bill."
            >
              <input
                id="profile-designation"
                maxLength={300}
                value={form.designation}
                onChange={(event) => setForm({ ...form, designation: event.target.value })}
                className={inputClass}
              />
            </Field>
            <Field id="profile-phone" label="Phone">
              <input
                id="profile-phone"
                type="tel"
                maxLength={20}
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                className={inputClass}
              />
            </Field>
            <div className="flex gap-3">
              <button type="button" onClick={() => setForm(null)} className={ghostButtonClass}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? "Saving…" : "Save profile"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <DetailRow label="Name" value={profile.name} />
            <DetailRow label="Name in Bangla" value={profile.nameBangla || "Not set"} />
            <DetailRow label="Designation and address" value={profile.designation || "Not set"} />
            <DetailRow label="Email" value={profile.email} />
            <DetailRow label="Phone" value={profile.phone || "Not set"} />
            <DetailRow label="NID" value={profile.nidMasked || "Not set"} />
            <DetailRow
              label="Responsibilities"
              value={
                <span className="flex flex-wrap justify-end gap-2">
                  {profile.roles.map((role) => (
                    <Badge key={role}>{ROLE_LABELS[role] || role}</Badge>
                  ))}
                </span>
              }
            />
            <button
              type="button"
              onClick={() => {
                setNotice("");
                setForm({
                  name: profile.name,
                  nameBangla: profile.nameBangla || "",
                  designation: profile.designation || "",
                  phone: profile.phone || "",
                });
              }}
              className={`${primaryButtonClass} my-3`}
            >
              Update profile
            </button>
          </>
        )}
      </Card>
      <Section title="Password">
        <p className="mb-3 text-sm text-muted">Use a password that you do not use anywhere else.</p>
        <Link to="/change-password" className={ghostButtonClass}>
          Change password
        </Link>
      </Section>
      <Section title="Sessions">
        <p className="mb-3 text-sm text-muted">
          If you signed in on a shared or lost device, you can sign out everywhere at once.
        </p>
        <button type="button" onClick={() => setAsking(true)} className={dangerGhostButtonClass}>
          Logout all devices
        </button>
      </Section>
      {asking && (
        <ConfirmDialog
          danger
          title="Logout all devices?"
          confirmLabel="Logout everywhere"
          onConfirm={logoutAll}
          onClose={() => setAsking(false)}
        >
          You will be signed out on every device, including this one, and must sign in again.
        </ConfirmDialog>
      )}
    </div>
  );
}
