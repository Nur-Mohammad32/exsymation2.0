import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useAdminAuth } from "../auth/AdminAuthContext.jsx";
import AuthPage from "../components/AuthPage.jsx";
import {
  ErrorBanner,
  Field,
  PasswordInput,
  inputClass,
  linkClass,
  primaryButtonClass,
} from "../components/ui/index.jsx";

export default function AdminLogin() {
  const { adminLogin } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    // Mirrors backend adminLoginSchema: trimmed, lowercased, 1-64 chars.
    if (!username.trim()) {
      setError("Enter your admin username.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setBusy(true);
    try {
      // Backend returns generic "Invalid credentials" — never reveals if username exists.
      await adminLogin(username.trim().toLowerCase(), password);
      navigate(location.state?.from || "/admin", { replace: true });
    } catch (err) {
      // Surface field-level details when the API returns them.
      const details = err.response?.data?.details?.fieldErrors;
      const firstDetail = (details && (details.username?.[0] || details.password?.[0])) || null;
      setError(firstDetail || err.response?.data?.error || "Invalid credentials");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPage title="Admin sign in" intro="Use your admin username to continue.">
      <form onSubmit={onSubmit} noValidate>
        <Field id="username" label="Username" required>
          <input
            id="username"
            type="text"
            placeholder="Enter your username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field id="password" label="Password" required>
          <PasswordInput
            id="password"
            placeholder="Enter your password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <ErrorBanner>{error}</ErrorBanner>
        <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full py-2.5`}>
          {busy ? "Signing in…" : "Login as admin"}
        </button>
      </form>
      <p className="mt-5 text-sm">
        <Link className={linkClass} to="/login">
          Login as teacher
        </Link>
      </p>
    </AuthPage>
  );
}
