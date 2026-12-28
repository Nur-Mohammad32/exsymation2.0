import { useState } from "react";
import { Link } from "react-router-dom";

import api from "../api/client.js";
import AuthPage from "../components/AuthPage.jsx";
import { ErrorBanner, Field, inputClass, linkClass, primaryButtonClass } from "../components/ui/index.jsx";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      // Generic response by design — no user enumeration.
      await api.post("/api/auth/forgot-password", { email: email.trim() });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.error || "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPage
      title="Forgot password"
      intro={done ? "If the email exists, a reset link was sent." : "Enter your university email."}
    >
      {!done && (
        <form onSubmit={onSubmit} noValidate>
          <Field id="email" label="Email" required>
            <input
              id="email"
              type="email"
              placeholder="name@university.edu"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <ErrorBanner>{error}</ErrorBanner>
          <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full py-2.5`}>
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
      <p className="mt-5 text-sm">
        <Link className={linkClass} to="/login">
          Back to sign in
        </Link>
      </p>
    </AuthPage>
  );
}
