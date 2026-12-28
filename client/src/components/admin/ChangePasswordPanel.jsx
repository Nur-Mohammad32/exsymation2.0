import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAdminAuth } from "../../auth/AdminAuthContext.jsx";
import { Card, ErrorBanner, Field, PageIntro, PasswordInput, primaryButtonClass } from "../ui/index.jsx";

export default function ChangePasswordPanel() {
  const { changePassword } = useAdminAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("New password must be different from the current one.");
      return;
    }
    setBusy(true);
    try {
      // Backend revokes all sessions here — you will sign in again.
      await changePassword(currentPassword, newPassword);
      navigate("/admin/login", { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || "Password change failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageIntro>You will be signed out and must sign in again with the new password.</PageIntro>
      <Card className="py-5">
        <form onSubmit={onSubmit} noValidate>
          <Field id="cp-current" label="Current password" required>
            <PasswordInput
              id="cp-current"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </Field>
          <Field id="cp-new" label="New password" required hint="At least 8 characters.">
            <PasswordInput
              id="cp-new"
              autoComplete="new-password"
              aria-describedby="cp-new-hint"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </Field>
          <Field id="cp-confirm" label="Confirm new password" required>
            <PasswordInput
              id="cp-confirm"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </Field>
          <ErrorBanner>{error}</ErrorBanner>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
      </Card>
    </div>
  );
}
