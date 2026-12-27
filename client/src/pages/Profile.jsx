import { useEffect, useState } from "react";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  Badge,
  Card,
  DetailRow,
  EmptyNote,
  ErrorBanner,
  Section,
  ghostButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  serverError,
} from "../components/chairman/ui.jsx";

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

  if (!profile) return error ? <ErrorBanner>{error}</ErrorBanner> : <EmptyNote>Loading your profile…</EmptyNote>;

  return (
    <div className="max-w-2xl">
      <ErrorBanner>{error}</ErrorBanner>
      {notice && (
        <p role="status" className="mb-4 text-sm text-[#b7ecc6]">
          {notice}
        </p>
      )}
      <Card className="mb-6">
        {form ? (
          <form onSubmit={submit} className="py-2">
            <label className={labelClass} htmlFor="profile-name">
              Name
            </label>
            <input
              id="profile-name"
              required
              maxLength={120}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className={`${inputClass} mb-4`}
            />
            <label className={labelClass} htmlFor="profile-phone">
              Phone
            </label>
            <input
              id="profile-phone"
              type="tel"
              maxLength={20}
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              className={`${inputClass} mb-4`}
            />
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
                setForm({ name: profile.name, phone: profile.phone || "" });
              }}
              className={`${primaryButtonClass} my-3`}
            >
              Update profile
            </button>
          </>
        )}
      </Card>
      <Section title="Sessions">
        <button
          type="button"
          onClick={logoutAll}
          className="rounded-xl border border-[#7a3b40] px-4 py-2 text-sm font-semibold text-[#ffd9dc]"
        >
          Logout all devices
        </button>
      </Section>
    </div>
  );
}
