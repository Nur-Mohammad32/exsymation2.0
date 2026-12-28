import { useState } from "react";

import api, { setAdminAccessToken } from "../../api/client.js";
import {
  DialogActions,
  ErrorBanner,
  Field,
  Icon,
  Modal,
  PasswordInput,
  dangerButtonClass,
  inputClass,
  primaryButtonClass,
  serverError,
} from "../ui/index.jsx";

// Asks for the admin's own password before an important change. The backend has no endpoint that
// only checks a password, so this signs in again (wrong password => 401), adopts the fresh
// access token, and then runs `action`.
export default function PasswordDialog({
  title,
  note,
  danger = false,
  confirmLabel,
  action,
  failed,
  onClose,
  onDone,
  onError,
}) {
  const storedUsername = sessionStorage.getItem("adminUsername") || "";
  const [username, setUsername] = useState(storedUsername);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    if (!username.trim()) {
      setError("Enter your admin username.");
      return;
    }
    if (!password) {
      setError("Enter your password to confirm.");
      return;
    }
    setBusy(true);
    let verified = false;
    try {
      const { data } = await api.post("/api/admin/login", { username: username.trim().toLowerCase(), password });
      setAdminAccessToken(data.accessToken);
      verified = true;
      await action();
      onDone();
    } catch (err) {
      if (!verified && err.response?.status === 401) {
        setError("Incorrect admin password.");
      } else {
        const message = serverError(err, failed);
        setError(message);
        if (verified) onError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="mb-5 flex gap-3">
        <Icon
          name={danger ? "alert" : "info"}
          className={`mt-0.5 h-6 w-6 ${danger ? "text-danger-ink" : "text-accent-ink"}`}
        />
        <p className="text-[15px] text-muted">{note} Enter your admin password to confirm.</p>
      </div>
      <form onSubmit={onSubmit} noValidate>
        {!storedUsername && (
          <Field id="v-user" label="Admin username" required>
            <input
              id="v-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              className={inputClass}
            />
          </Field>
        )}
        <Field id="v-pass" label="Your password" required>
          <PasswordInput
            id="v-pass"
            placeholder="Enter your password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        <ErrorBanner>{error}</ErrorBanner>
        <DialogActions onCancel={onClose}>
          <button type="submit" disabled={busy} className={danger ? dangerButtonClass : primaryButtonClass}>
            {busy ? "Checking…" : confirmLabel}
          </button>
        </DialogActions>
      </form>
    </Modal>
  );
}
