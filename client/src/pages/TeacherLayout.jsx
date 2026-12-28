import { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import AppShell from "../components/AppShell.jsx";
import { serverError } from "../components/ui/index.jsx";
import ChangePassword from "./ChangePassword.jsx";

const TEACHER = {
  title: "Teacher",
  note: "Your own work as a teacher",
  items: [
    { to: "/courses", icon: "book", label: "Current courses" },
    { to: "/teacher", icon: "clipboard", label: "Current responsibilities" },
    { to: "/profile", icon: "user", label: "Personal profile" },
    { to: "/documents", icon: "inbox", label: "কার্যবিবরণী (Meeting Minutes)" },
    { to: "/history", icon: "history", label: "Teaching history" },
    { to: "/committees", icon: "badge", label: "Assigned committees" },
    { to: "/change-password", icon: "lock", label: "Change password" },
  ],
};
const DEPARTMENT = {
  title: "Department Chairman",
  note: "Managing the department",
  items: [
    { to: "/chairman", icon: "home", label: "Department overview" },
    { to: "/chairman/teachers", icon: "users", label: "Teachers" },
    { to: "/chairman/batches", icon: "layers", label: "Batches" },
    { to: "/chairman/committees", icon: "badge", label: "Create & edit committees" },
  ],
};

const manages = (row) => row.permissions.isCommitteeChairman;

// One group for the committees the teacher chairs and one for those they only belong to. Each opens the committee
// being viewed if it is of that kind, or else the current one, so viewing one never takes away the other's options.
function committeeSections(committees, pathname) {
  const openId = pathname.match(/^\/committees\/([^/]+)/)?.[1];
  const viewed = (row) => row._id === openId;
  const active = (row) => row.status === "active";
  const own = committees.filter(manages);
  const others = committees.filter((row) => !manages(row));
  const sections = [];

  const chaired = own.find(viewed) || own.find((row) => row.permissions.canManageExam) || own[0];
  if (chaired) {
    const base = `/committees/${chaired._id}`;
    sections.push({
      title: "Exam Committee Chairman",
      note: "Managing your exam committee",
      items: [
        { to: base, icon: "home", label: "Committee overview" },
        { to: `${base}/assignments`, icon: "clipboard", label: "Committee Assignments", nested: true },
        { to: `${base}/routine`, icon: "calendar", label: "Routine Management", nested: true },
        { to: `${base}/minutes`, icon: "document", label: "Create & Send Meeting Minutes (কার্যবিবরণী)", nested: true },
      ],
    });
  }

  // A chairman's old memberships stay under "Assigned committees" until one is opened.
  const joined = others.find(viewed) || others.find(active) || (chaired ? null : others[0]);
  if (joined) {
    const base = `/committees/${joined._id}`;
    sections.push({
      title: "Exam Committee Member",
      note: "View only",
      items: [
        { to: base, icon: "home", label: "Committee overview" },
        { to: `${base}/assignments`, icon: "clipboard", label: "Committee Assignments", nested: true },
        { to: `${base}/routine`, icon: "calendar", label: "Exam Routine", nested: true },
      ],
    });
  }
  return sections;
}

const isOpen = ({ to, nested }, pathname) => pathname === to || (nested && pathname.startsWith(`${to}/`));

// One dashboard for every teacher. Extra responsibilities only add menu items; the API
// checks each permission itself.
function Shell() {
  const { user, roles, logout } = useAuth();
  const { pathname } = useLocation();
  const [allNotifications, setNotifications] = useState([]);
  const notifications = useMemo(() => allNotifications.filter((row) => !row.read), [allNotifications]);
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
        if (!cancelled) setNotifications(data.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const dismiss = useCallback((id) => {
    setNotifications((current) => current.map((row) => (row._id === id ? { ...row, read: true } : row)));
    api.patch(`/api/notifications/${id}/read`).catch(() => {});
  }, []);

  const newDocuments = notifications.filter((row) => row.link?.startsWith("/documents")).length;

  // One group per role, the special responsibilities first and the teacher's own work last.
  const sections = [];
  if (roles.includes("chairman")) sections.push(DEPARTMENT);
  if (committees) sections.push(...committeeSections(committees, pathname));
  sections.push(TEACHER);
  const section = sections.find(({ items }) => items.some((item) => isOpen(item, pathname)));
  const label = section?.items.find((item) => isOpen(item, pathname)).label || "Dashboard";

  // Which groups belong here is known once the committees are loaded.
  const menu =
    committees &&
    sections.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        active: isOpen(item, pathname),
        count: item.to === "/documents" ? newDocuments : 0,
      })),
    }));

  return (
    <AppShell
      sections={menu}
      title={label}
      role={section?.title || "Teacher"}
      name={user?.name}
      profileTo="/profile"
      notifications={notifications}
      onDismiss={dismiss}
      onLogout={logout}
    >
      <Outlet context={{ notifications, allNotifications, dismiss, committees, committeeError, loadCommittees }} />
    </AppShell>
  );
}

export default function TeacherLayout() {
  const { mustChangePassword } = useAuth();
  // Nothing else is available until the first password is changed.
  return mustChangePassword ? <ChangePassword /> : <Shell />;
}
