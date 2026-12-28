import { Navigate, useParams } from "react-router-dom";

import { useAdminAuth } from "../auth/AdminAuthContext.jsx";
import AppShell from "../components/AppShell.jsx";
import BatchesPanel from "../components/admin/BatchesPanel.jsx";
import ChairmanPanel from "../components/admin/ChairmanPanel.jsx";
import ChangePasswordPanel from "../components/admin/ChangePasswordPanel.jsx";
import CourseTeachersPanel from "../components/admin/CourseTeachersPanel.jsx";
import CoursesPanel from "../components/admin/CoursesPanel.jsx";
import OverviewPanel from "../components/admin/OverviewPanel.jsx";
import RatesPanel from "../components/admin/RatesPanel.jsx";
import TeachersPanel from "../components/admin/TeachersPanel.jsx";

const SECTIONS = [
  {
    title: "Admin",
    note: "Setting up the department",
    items: [
      { key: "", label: "Dashboard", icon: "home", Panel: OverviewPanel },
      { key: "teachers", label: "Teachers", icon: "users", Panel: TeachersPanel },
      { key: "chairman", label: "Department Chairman", icon: "badge", Panel: ChairmanPanel },
      { key: "batches", label: "Batches", icon: "layers", Panel: BatchesPanel },
      { key: "courses", label: "Courses", icon: "book", Panel: CoursesPanel },
    ],
  },
  {
    title: "Examination",
    note: "Examiners and payments",
    items: [
      {
        key: "course-teachers",
        label: "Course teachers (First Examiner)",
        icon: "clipboard",
        Panel: CourseTeachersPanel,
      },
      { key: "rates", label: "Payment rates", icon: "money", Panel: RatesPanel },
    ],
  },
  {
    title: "Account",
    items: [{ key: "change-password", label: "Change password", icon: "lock", Panel: ChangePasswordPanel }],
  },
];

export default function AdminDashboard() {
  const { admin, adminLogout } = useAdminAuth();
  const { page = "" } = useParams();
  const open = SECTIONS.flatMap(({ items }) => items).find((item) => item.key === page);
  if (!open) return <Navigate to="/admin" replace />;
  const { Panel } = open;

  return (
    <AppShell
      sections={SECTIONS.map((section) => ({
        ...section,
        items: section.items.map(({ key, label, icon }) => ({
          to: key ? `/admin/${key}` : "/admin",
          label,
          icon,
          active: key === page,
        })),
      }))}
      title={open.label}
      role="Admin"
      name={admin?.username || "Admin"}
      onLogout={adminLogout}
    >
      <Panel />
    </AppShell>
  );
}
