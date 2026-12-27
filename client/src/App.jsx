import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider, useAuth } from "./auth/AuthContext.jsx";
import { AdminAuthProvider, useAdminAuth } from "./auth/AdminAuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AdminProtectedRoute from "./components/AdminProtectedRoute.jsx";
import Login from "./pages/Login.jsx";
import AdminLogin from "./pages/AdminLogin.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import ChairmanDashboard from "./pages/ChairmanDashboard.jsx";
import CommitteeDashboard from "./pages/CommitteeDashboard.jsx";
import Documents from "./pages/Documents.jsx";
import ChangePassword from "./pages/ChangePassword.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";

function PublicOnly({ children }) {
  const { isAuthenticated, restoring, mustChangePassword } = useAuth();
  if (restoring) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#232329] p-6 text-[#f2f2f4]">
        <p className="text-[15px] text-[#b9b9c2]">Loading…</p>
      </main>
    );
  }
  if (isAuthenticated) {
    return <Navigate to={mustChangePassword ? "/change-password" : "/"} replace />;
  }
  return children;
}

function AdminPublicOnly({ children }) {
  const { isAdminAuthenticated, restoring } = useAdminAuth();
  if (restoring) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#232329] p-6 text-[#f2f2f4]">
        <p className="text-[15px] text-[#b9b9c2]">Loading…</p>
      </main>
    );
  }
  if (isAdminAuthenticated) {
    return <Navigate to="/admin" replace />;
  }
  return children;
}

// The Department Chairman starts on the chairman dashboard, everyone else on the teacher page.
function Home() {
  const { roles } = useAuth();
  return roles.includes("chairman") ? <Navigate to="/chairman" replace /> : <Dashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <AdminAuthProvider>
        <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <Login />
            </PublicOnly>
          }
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route
          path="/change-password"
          element={
            <ProtectedRoute>
              <ChangePassword />
            </ProtectedRoute>
          }
        />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        {/* Example role-gated page: chairman-only sees this only in UI; API enforces it. */}
        <Route
          path="/chairman"
          element={
            <ProtectedRoute roles={["chairman"]}>
              <ChairmanDashboard />
            </ProtectedRoute>
          }
        />
        {/* Open to every teacher: the API returns only the committees they belong to. */}
        <Route
          path="/committees"
          element={
            <ProtectedRoute>
              <CommitteeDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/documents"
          element={
            <ProtectedRoute>
              <Documents />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/login"
          element={
            <AdminPublicOnly>
              <AdminLogin />
            </AdminPublicOnly>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminProtectedRoute>
              <AdminDashboard />
            </AdminProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AdminAuthProvider>
    </AuthProvider>
  );
}
