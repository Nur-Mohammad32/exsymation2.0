import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import Tabs, { NewCount } from "../components/Tabs.jsx";
import { serverError } from "../components/chairman/ui.jsx";
import ChangePassword from "./ChangePassword.jsx";

// The main menu holds one entry per responsibility. The pages of each are tabs inside it.
const TEACHER = {
  key: "teacher",
  label: "Manage Your Teacher Profile",
  to: "/teacher",
  items: [
    { to: "/teacher", label: "My responsibilities" },
    { to: "/documents", label: "Meeting Minutes (কার্যবিবরণী)" },
    { to: "/bills", label: "Generate bill" },
    { to: "/profile", label: "Profile" },
    { to: "/change-password", label: "Change password" },
  ],
};
const DEPARTMENT = {
  key: "department",
  label: "Manage Department",
  to: "/chairman",
  items: [
    { to: "/chairman", label: "Overview" },
    { to: "/chairman/teachers", label: "Teachers" },
    { to: "/chairman/batches", label: "Batches" },
    { to: "/chairman/committees", label: "Exam committees" },
  ],
};

const isUnder = (pathname, base) => pathname === base || pathname.startsWith(`${base}/`);

// One dashboard for every teacher. Extra responsibilities only add menu items; the API
// checks each permission itself.
function Shell() {
  const { user, roles, logout } = useAuth();
  const { pathname } = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [committees, setCommittees] = useState(null);
  const [committeeError, setCommitteeError] = useState("");

  const loadCommittees = useCallback(async () => {
    try {
      const { data } = await api.get("/api/committees", { params: { mine: true } });
      setCommittees(data.data || []);
      setCommitteeError("");
    } catch (err) {
      setCommittees((current) => current || []);
      setCommitteeError(serverError(err, "Could not load your exam committees"));
    }
  }, []);

  useEffect(() => {
    loadCommittees();
  }, [loadCommittees]);

  // Checked again on every page change, so new ones appear without a reload.
  useEffect(() => {
    let cancelled = false;
    api
      .get("/api/notifications")
      .then(({ data }) => {
        if (!cancelled) setNotifications(data.data.filter((row) => !row.read));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const dismiss = useCallback((id) => {
    setNotifications((current) => current.filter((row) => row._id !== id));
    api.patch(`/api/notifications/${id}/read`).catch(() => {});
  }, []);

  const newDocuments = notifications.filter((row) => row.link?.startsWith("/documents")).length;
  const withCount = (item) => (item.to === "/documents" ? { ...item, count: newDocuments } : item);
  const teacherItems = TEACHER.items.map(withCount);

  const sections = [];
  if (roles.includes("chairman")) sections.push(DEPARTMENT);
  if (committees?.length > 0) {
    const manages = committees.some((row) => row.permissions.isCommitteeChairman);
    sections.push({
      key: "committee",
      label: manages ? "Manage Exam Committee" : "Exam Committee",
      to: "/committees",
    });
  }
  sections.push({ ...TEACHER, items: teacherItems, count: newDocuments });

  let currentKey = "teacher";
  if (isUnder(pathname, "/chairman")) currentKey = "department";
  else if (isUnder(pathname, "/committees")) currentKey = "committee";
  const current = sections.find((section) => section.key === currentKey);
  const page = current?.items?.find((item) => item.to === pathname);
  const label = page?.label || current?.label || "Dashboard";

  // A teacher with no other responsibility needs no second level.
  const single = sections.length === 1;
  const menu = single ? teacherItems : sections;
  const isActive = (item) => (single ? item.to === pathname : item.key === currentKey);

  useEffect(() => {
    document.title = `${label} · Exsymation`;
    return () => {
      document.title = "Exsymation";
    };
  }, [label]);

  return (
    <div className="flex min-h-screen flex-col bg-[#232329] text-[#f2f2f4] md:flex-row">
      <aside className="shrink-0 border-b border-[#45454e] bg-[#2e2e35] p-4 md:w-64 md:border-b-0 md:border-r">
        <div className="mb-4 flex items-center gap-3 px-2 pt-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#f2f2f4] text-base font-extrabold text-[#232329]">
            E
          </span>
          <span className="text-[15px] font-bold">Exsymation</span>
        </div>
        {/* Which entries belong here is known once the committees are loaded. */}
        {committees !== null && (
          <nav aria-label="Main menu" className="flex flex-col gap-1">
            {menu.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive(item) ? "page" : undefined}
                className={`flex items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold ${
                  isActive(item) ? "bg-[#f2f2f4] text-[#232329]" : "text-[#b9b9c2]"
                }`}
              >
                {item.label}
                <NewCount value={item.count} />
              </Link>
            ))}
          </nav>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[#45454e] bg-[#2e2e35] px-6 py-4">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{label}</p>
            <p className="truncate text-sm text-[#b9b9c2]">{user?.name}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="shrink-0 rounded-xl bg-[#f2f2f4] px-4 py-2 text-sm font-semibold text-[#232329]"
          >
            Logout
          </button>
        </header>
        <main className="mx-auto w-full max-w-6xl px-6 py-8">
          {!single && page && <Tabs label={current.label} items={current.items} />}
          <Outlet
            context={{
              notifications,
              dismiss,
              committees,
              committeeError,
              loadCommittees,
            }}
          />
        </main>
      </div>
    </div>
  );
}

export default function TeacherLayout() {
  const { mustChangePassword } = useAuth();
  // Nothing else is available until the first password is changed.
  return mustChangePassword ? <ChangePassword /> : <Shell />;
}
