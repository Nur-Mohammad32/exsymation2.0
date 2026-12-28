import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { NewCount } from "../components/Tabs.jsx";
import { serverError } from "../components/chairman/ui.jsx";
import ChangePassword from "./ChangePassword.jsx";

const TEACHER = {
  title: "Teacher",
  note: "Your own work as a teacher",
  items: [
    { to: "/teacher", label: "My responsibilities" },
    { to: "/documents", label: "Received Meeting Minutes (কার্যবিবরণী)" },
    { to: "/bills", label: "Generate bill" },
    { to: "/profile", label: "My profile" },
    { to: "/change-password", label: "Change password" },
  ],
};
const DEPARTMENT = {
  title: "Department Chairman",
  note: "Managing the department",
  items: [
    { to: "/chairman", label: "Department overview" },
    { to: "/chairman/teachers", label: "Teachers" },
    { to: "/chairman/batches", label: "Batches" },
    { to: "/chairman/committees", label: "Create & edit committees" },
  ],
};

// The committee pages open the committee being viewed, or else the one the teacher runs now.
function committeeSection(committees, pathname) {
  const openId = pathname.match(/^\/committees\/([^/]+)/)?.[1];
  const manages = (row) => row.permissions.isCommitteeChairman;
  const target =
    committees.find((row) => row._id === openId) ||
    committees.find((row) => row.permissions.canManageExam) ||
    committees.find(manages) ||
    committees.find((row) => row.status === "active") ||
    committees[0];
  const base = `/committees/${target._id}`;
  const list = { to: "/committees", label: "My exam committees", also: base };
  const assignments = { to: `${base}/assignments`, label: "Committee Assignments", nested: true };
  if (!committees.some(manages)) {
    return {
      title: "Exam Committee Member",
      note: "View only",
      items: [list, assignments, { to: `${base}/routine`, label: "Exam Routine", nested: true }],
    };
  }
  return {
    title: "Exam Committee Chairman",
    note: "Managing your exam committee",
    items: [
      list,
      assignments,
      { to: `${base}/routine`, label: "Routine Management", nested: true },
      { to: `${base}/minutes`, label: "Create & Send Meeting Minutes (কার্যবিবরণী)", nested: true },
    ],
  };
}

const isOpen = ({ to, also, nested }, pathname) =>
  pathname === to || pathname === also || (nested && pathname.startsWith(`${to}/`));

// One dashboard for every teacher. Extra responsibilities only add menu items; the API
// checks each permission itself.
function Shell() {
  const { user, roles, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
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

  // One group per role, the special responsibilities first and the teacher's own work last.
  const sections = [];
  if (roles.includes("chairman")) sections.push(DEPARTMENT);
  if (committees?.length > 0) sections.push(committeeSection(committees, pathname));
  sections.push(TEACHER);
  const section = sections.find(({ items }) => items.some((item) => isOpen(item, pathname)));
  const label = section?.items.find((item) => isOpen(item, pathname)).label || "Dashboard";

  useEffect(() => {
    document.title = `${label} · Exsymation`;
    return () => {
      document.title = "Exsymation";
    };
  }, [label]);

  return (
    <div className="flex min-h-screen flex-col bg-[#232329] text-[#f2f2f4] md:flex-row">
      <aside className="shrink-0 border-b border-[#45454e] bg-[#2e2e35] p-4 md:w-72 md:border-b-0 md:border-r">
        <div className="mb-4 flex items-center gap-3 px-2 pt-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#f2f2f4] text-base font-extrabold text-[#232329]">
            E
          </span>
          <span className="text-[15px] font-bold">Exsymation</span>
        </div>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="main-menu"
          onClick={() => setMenuOpen(!menuOpen)}
          className="w-full rounded-xl border border-[#55555f] px-4 py-2.5 text-left text-[15px] font-semibold md:hidden"
        >
          {menuOpen ? "Close menu" : "Menu"}
        </button>
        {/* Which groups belong here is known once the committees are loaded. */}
        {committees !== null && (
          <nav id="main-menu" aria-label="Main menu" className={`${menuOpen ? "mt-4" : "hidden"} md:block`}>
            {sections.map(({ title, note, items }) => (
              <section
                key={title}
                aria-label={title}
                className="mb-4 rounded-2xl border border-[#45454e] bg-[#29292f] p-2"
              >
                <div className="mb-1 border-b border-[#45454e] px-3 pb-2 pt-1">
                  <h2 className="text-[15px] font-bold text-[#c5dcff]">{title}</h2>
                  <p className="text-xs text-[#b9b9c2]">{note}</p>
                </div>
                {items.map((item) => {
                  const active = isOpen(item, pathname);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                        active ? "bg-[#f2f2f4] text-[#232329]" : "text-[#d7d7dd]"
                      }`}
                    >
                      {item.label}
                      {item.to === "/documents" && <NewCount value={newDocuments} />}
                    </Link>
                  );
                })}
              </section>
            ))}
          </nav>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[#45454e] bg-[#2e2e35] px-6 py-4">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{label}</p>
            <p className="truncate text-sm text-[#b9b9c2]">
              {section && <span className="font-semibold text-[#c5dcff]">{section.title}</span>}
              {section && " · "}
              {user?.name}
            </p>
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
