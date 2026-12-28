import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import { LoadingPage } from "./AuthPage.jsx";

// UI-only visibility guard — the backend is the real enforcement.
// roles: require ANY of the listed roles (backend requireAnyRole semantics).
// Must-change-password users are forced to /change-password first.
export default function ProtectedRoute({ children, roles }) {
  const { isAuthenticated, restoring, signedOut, roles: userRoles, mustChangePassword } = useAuth();
  const location = useLocation();

  if (restoring) {
    return <LoadingPage />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={signedOut ? null : { from: location.pathname + location.search }} />;
  }

  if (mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  if (roles && roles.length > 0 && !roles.some((r) => userRoles.includes(r))) {
    return (
      <section className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
        <h2 className="mb-2 text-lg font-bold">You cannot open this page</h2>
        <p className="text-[15px] text-muted">Your account does not have permission for it.</p>
      </section>
    );
  }

  return children;
}
