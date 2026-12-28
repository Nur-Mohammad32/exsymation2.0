import { Navigate, useLocation } from "react-router-dom";

import { useAdminAuth } from "../auth/AdminAuthContext.jsx";
import { LoadingPage } from "./AuthPage.jsx";

// UI-only visibility guard — the backend (protectAdmin) is the real enforcement.
export default function AdminProtectedRoute({ children }) {
  const { isAdminAuthenticated, restoring } = useAdminAuth();
  const location = useLocation();

  if (restoring) {
    return <LoadingPage />;
  }

  if (!isAdminAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}
