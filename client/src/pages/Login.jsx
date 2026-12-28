import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import AuthPage from "../components/AuthPage.jsx";
import {
  ErrorBanner,
  Field,
  PasswordInput,
  inputClass,
  linkClass,
  primaryButtonClass,
} from "../components/ui/index.jsx";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    // Friendly client-side check: the API only accepts email format (not phone/numbers).
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid university email address (e.g. name@university.edu).");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setBusy(true);
    try {
      // Backend returns generic "Invalid credentials" — never reveals if email exists.
      const result = await login(email.trim(), password);
      if (result.mustChangePassword) {
        navigate("/change-password", { replace: true });
      } else {
        navigate(location.state?.from || "/", { replace: true });
      }
    } catch (err) {
      // Surface field-level details when the API returns them (e.g. bad email format).
      const details = err.response?.data?.details?.fieldErrors;
      const firstDetail = (details && (details.email?.[0] || details.password?.[0])) || null;
      setError(firstDetail || err.response?.data?.error || "Invalid credentials");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPage title="Teacher sign in" intro="Use your university email to continue.">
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
          {busy ? "Signing in…" : "Login as teacher"}
        </button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm">
        <Link className={linkClass} to="/forgot-password">
          Forgot password?
        </Link>
        <Link className={linkClass} to="/admin/login">
          Login as admin
        </Link>
      </div>
    </AuthPage>
  );
}
