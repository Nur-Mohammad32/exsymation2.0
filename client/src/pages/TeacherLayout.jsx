import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { serverError } from "../components/chairman/ui.jsx";
import ChangePassword from "./ChangePassword.jsx";

const COMMON = [
  { to: "/", label: "Home" },
  { to: "/profile", label: "Profile" },
  { to: "/documents", label: "কার্যবিবরণী" },
  { to: "/bills", label: "Generate bill" },
  { to: "/change-password", label: "Change password" },
];
const DEPARTMENT = [
  { to: "/chairman/teachers", label: "Teachers" },
  { to: "/chairman/batches", label: "Batches" },
  { to: "/chairman/committees", label: "Exam committees" },
];
const COMMITTEE = [
  { to: "/committees", label: "Committee overview" },
  { to: "/committees/examiners", label: "Examiners & tabulators" },
  { to: "/committees/theory", label: "Theory routine" },
  { to: "/committees/lab", label: "Lab routine" },
];
const PREPARE = { to: "/committees/proceedings", label: "Prepare কার্যবিবরণী" };

// One dashboard for every teacher. Extra responsibilities only add menu items; the API
// checks each permission itself.
function Shell() {
  const { user, roles, logout } = useAuth();
  const { pathname } = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [committees, setCommittees] = useState(null);
  const [committeeId, setCommitteeId] = useState("");
  const [committeeError, setCommitteeError] = useState("");

  const loadCommittees = useCallback(async () => {
    try {
      const { data } = await api.get("/api/committees", { params: { mine: true } });
      const rows = data.data || [];
      setCommittees(rows);
      setCommitteeError("");
      // Open the committee they run first, then any active one.
      setCommitteeId((current) => {
        if (rows.some((row) => row._id === current)) return current;
        const first =
          rows.find((row) => row.permissions.canManageExam) ||
          rows.find((row) => row.status === "active") ||
          rows[0];
        return first?._id || "";
      });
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

  const runsCommittee = committees?.some((row) => row.permissions.isCommitteeChairman);
  const groups = [{ items: COMMON }];
  if (roles.includes("chairman")) groups.push({ title: "Department Chairman", items: DEPARTMENT });
  if (committees?.length > 0) {
    groups.push({ title: "Exam committee", items: runsCommittee ? [...COMMITTEE, PREPARE] : COMMITTEE });
  }
  const newDocuments = notifications.filter((row) => row.link?.startsWith("/documents")).length;
  const label =
    [...COMMON, ...DEPARTMENT, ...COMMITTEE, PREPARE].find((item) => item.to === pathname)?.label ||
    "Dashboard";

  useEffect(() => {
    document.title = `${label} · Exsymation`;
    return () => {
      document.title = "Exsymation";
    };
  }, [label]);

  return (
    <div className="flex min-h-screen flex-col bg-[#232329] text-[#f2f2f4] md:flex-row">
      <aside className="shrink-0 border-b border-[#45454e] bg-[#2e2e35] p-4 md:w-60 md:border-b-0 md:border-r">
        <div className="mb-4 flex items-center gap-3 px-2 pt-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#f2f2f4] text-base font-extrabold text-[#232329]">
            E
          </span>
          <span className="text-[15px] font-bold">Exsymation</span>
        </div>
        <nav aria-label="Dashboard" className="flex gap-1 overflow-x-auto md:flex-col">
          {groups.map(({ title, items }) => (
            <div key={title || "common"} className="flex shrink-0 gap-1 md:flex-col">
              {title && (
                <p className="self-center whitespace-nowrap px-4 text-xs font-bold uppercase tracking-wide text-[#8f8f9a] md:mt-4 md:self-start md:pb-1">
                  {title}
                </p>
              )}
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end
                  className={({ isActive }) =>
                    `flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-[15px] font-semibold ${
                      isActive ? "bg-[#f2f2f4] text-[#232329]" : "text-[#b9b9c2]"
                    }`
                  }
                >
                  {item.label}
                  {item.to === "/documents" && newDocuments > 0 && (
                    <span className="rounded-full bg-[#c5dcff] px-2 text-xs font-bold text-[#26313e]">
                      {newDocuments}
                      <span className="sr-only"> new</span>
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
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
          <Outlet
            context={{
              notifications,
              dismiss,
              committees,
              committeeId,
              setCommitteeId,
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
