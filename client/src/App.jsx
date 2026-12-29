import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider, useAuth } from "./auth/AuthContext.jsx";
import { AdminAuthProvider, useAdminAuth } from "./auth/AdminAuthContext.jsx";
import { LoadingPage } from "./components/AuthPage.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AdminProtectedRoute from "./components/AdminProtectedRoute.jsx";
import Login from "./pages/Login.jsx";
import AdminLogin from "./pages/AdminLogin.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import ChangePassword from "./pages/ChangePassword.jsx";
import CommitteeList from "./pages/CommitteeList.jsx";
import CommitteePage from "./pages/CommitteePage.jsx";
import CurrentCourses from "./pages/CurrentCourses.jsx";
import DepartmentOverview from "./components/chairman/OverviewPanel.jsx";
import Documents from "./pages/Documents.jsx";
import Landing from "./pages/Landing.jsx";
import Profile from "./pages/Profile.jsx";
import Responsibilities from "./pages/Responsibilities.jsx";
import TeacherLayout from "./pages/TeacherLayout.jsx";
import TeachingHistory from "./pages/TeachingHistory.jsx";
import BatchesPanel from "./components/chairman/BatchesPanel.jsx";
import CommitteesPanel from "./components/chairman/CommitteesPanel.jsx";
import TeachersPanel from "./components/chairman/TeachersPanel.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";

function PublicOnly({ children }) {
  const { isAuthenticated, restoring, mustChangePassword } = useAuth();
  if (restoring) {
    return <LoadingPage />;
  }
  if (isAuthenticated) {
    return <Navigate to={mustChangePassword ? "/change-password" : "/"} replace />;
  }
  return children;
}

function AdminPublicOnly({ children }) {
  const { isAdminAuthenticated, restoring } = useAdminAuth();
  if (restoring) {
    return <LoadingPage />;
  }
  if (isAdminAuthenticated) {
    return <Navigate to="/admin" replace />;
  }
  return children;
}

const forChairman = (panel) => <ProtectedRoute roles={["chairman"]}>{panel}</ProtectedRoute>;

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
          {/* One dashboard for every teacher. The API enforces who may do what. */}
          <Route
            element={
              <ProtectedRoute>
                <TeacherLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Landing />} />
            <Route path="/courses" element={<CurrentCourses />} />
            <Route path="/teacher" element={<Responsibilities />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/history" element={<TeachingHistory />} />
            {/* Bills are made below each কার্যবিবরণী. Old links still work. */}
            <Route path="/bills" element={<Navigate to="/documents" replace />} />
            <Route path="/change-password" element={<ChangePassword />} />
            <Route path="/chairman" element={forChairman(<DepartmentOverview />)} />
            <Route path="/chairman/teachers" element={forChairman(<TeachersPanel />)} />
            <Route path="/chairman/batches" element={forChairman(<BatchesPanel />)} />
            <Route path="/chairman/committees" element={forChairman(<CommitteesPanel />)} />
            <Route path="/committees" element={<CommitteeList />} />
            <Route path="/committees/:committeeId/:group?/:view?" element={<CommitteePage />} />
          </Route>
          <Route
            path="/admin/login"
            element={
              <AdminPublicOnly>
                <AdminLogin />
              </AdminPublicOnly>
            }
          />
          <Route
            path="/admin/:page?"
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
