import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider, useAuth } from "./auth/AuthContext.jsx";
import { AdminAuthProvider, useAdminAuth } from "./auth/AdminAuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AdminProtectedRoute from "./components/AdminProtectedRoute.jsx";
import Login from "./pages/Login.jsx";
import AdminLogin from "./pages/AdminLogin.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import Bills from "./pages/Bills.jsx";
import ChangePassword from "./pages/ChangePassword.jsx";
import CommitteePage from "./pages/CommitteePage.jsx";
import Documents from "./pages/Documents.jsx";
import Home from "./pages/Home.jsx";
import Profile from "./pages/Profile.jsx";
import TeacherLayout from "./pages/TeacherLayout.jsx";
import BatchesPanel from "./components/chairman/BatchesPanel.jsx";
import CommitteesPanel from "./components/chairman/CommitteesPanel.jsx";
import TeachersPanel from "./components/chairman/TeachersPanel.jsx";
import CommitteeOverview from "./components/committee/CommitteeOverview.jsx";
import ExaminersPanel from "./components/committee/ExaminersPanel.jsx";
import ProceedingsPanel from "./components/committee/ProceedingsPanel.jsx";
import RoutinePanel from "./components/committee/RoutinePanel.jsx";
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

const forChairman = (panel) => <ProtectedRoute roles={["chairman"]}>{panel}</ProtectedRoute>;
const committeePage = (Panel) => <CommitteePage Panel={Panel} />;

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
          <Route path="/" element={<Home />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route path="/chairman/teachers" element={forChairman(<TeachersPanel />)} />
          <Route path="/chairman/batches" element={forChairman(<BatchesPanel />)} />
          <Route path="/chairman/committees" element={forChairman(<CommitteesPanel />)} />
          <Route path="/committees" element={committeePage(CommitteeOverview)} />
          <Route path="/committees/examiners" element={committeePage(ExaminersPanel)} />
          {/* Keys, so moving between the two routines starts fresh. */}
          <Route path="/committees/theory" element={<CommitteePage key="theory" Panel={RoutinePanel} kind="theory" />} />
          <Route path="/committees/lab" element={<CommitteePage key="lab" Panel={RoutinePanel} kind="lab" />} />
          <Route path="/committees/proceedings" element={committeePage(ProceedingsPanel)} />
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
