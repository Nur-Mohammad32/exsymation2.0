import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import AuthPage from "../components/AuthPage.jsx";
import {
  Card,
  ErrorBanner,
  Field,
  PasswordInput,
  ghostButtonClass,
  inputClass,
  primaryButtonClass,
} from "../components/ui/index.jsx";

// Fills the screen on first login. Otherwise it is a page of the dashboard.
export default function ChangePassword() {
  const { user, changePassword, logout, mustChangePassword } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(user?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter your account email.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      // Backend revokes all sessions here — you will sign in again.
      await changePassword(email.trim(), currentPassword, newPassword);
      navigate("/login", { replace: true });
    } catch (err) {
      const details = err.response?.data?.details?.fieldErrors;
      const firstDetail =
        (details && (details.email?.[0] || details.currentPassword?.[0] || details.newPassword?.[0])) || null;
      setError(firstDetail || err.response?.data?.error || "Password change failed");
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <>
      <form onSubmit={onSubmit} noValidate>
        <Field id="email" label="Email" required>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field id="current" label="Current password" required>
          <PasswordInput
            id="current"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </Field>
        <Field id="next" label="New password" required>
          <PasswordInput
            id="next"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </Field>
        <ErrorBanner>{error}</ErrorBanner>
        <button
          type="submit"
          disabled={busy}
          className={`${primaryButtonClass} ${mustChangePassword ? "w-full py-2.5" : ""}`}
        >
          {busy ? "Saving…" : "Save new password"}
        </button>
      </form>
      {mustChangePassword && (
        <button type="button" onClick={logout} className={`${ghostButtonClass} mt-3 w-full py-2.5`}>
          Logout
        </button>
      )}
    </>
  );

  if (mustChangePassword) {
    return <AuthPage title="Change password">{form}</AuthPage>;
  }
  return (
    <div className="max-w-lg">
      <Card className="py-5">{form}</Card>
    </div>
  );
}
