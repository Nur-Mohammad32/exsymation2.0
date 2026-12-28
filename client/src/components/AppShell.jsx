import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import NotificationMenu from "./Notifications.jsx";
import { Dialog, Icon, Loading, Logo, ThemeToggle, ghostButtonClass, iconButtonClass } from "./ui/index.jsx";

const KEY = "sidebar-collapsed";

function Count({ value, small }) {
  if (!value) return null;
  return (
    <span
      className={`rounded-full bg-accent px-1.5 text-xs font-bold text-on-accent ${small ? "absolute -right-1 -top-1" : ""}`}
    >
      {value}
      <span className="sr-only"> new</span>
    </span>
  );
}

// The menu, in one group per role. `collapsed` shows only the icons, with tooltips.
function Menu({ sections, collapsed, onOpen }) {
  return (
    <nav aria-label="Main menu" className={collapsed ? "px-2" : "px-3"}>
      {sections.map(({ title, note, items }) => (
        <section key={title} aria-label={title} className="mb-3 border-b border-line pb-3 last:border-0">
          <div className={collapsed ? "sr-only" : "px-3 pb-1.5 pt-1"}>
            <h2 className="text-sm font-bold">{title}</h2>
            {note && <p className="text-xs text-muted">{note}</p>}
          </div>
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              title={collapsed ? item.label : undefined}
              aria-current={item.active ? "page" : undefined}
              onClick={onOpen}
              className={`mb-0.5 flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                collapsed ? "justify-center" : ""
              } ${
                item.active
                  ? "bg-accent-soft font-semibold text-accent-ink shadow-[inset_3px_0_0_var(--color-accent-ink)]"
                  : "text-ink hover:bg-sunken"
              }`}
            >
              <span className="relative">
                <Icon name={item.icon} className={`h-5 w-5 ${item.active ? "" : "text-muted"}`} />
                {collapsed && <Count value={item.count} small />}
              </span>
              <span className={collapsed ? "sr-only" : "min-w-0 flex-1"}>{item.label}</span>
              {!collapsed && <Count value={item.count} />}
            </Link>
          ))}
        </section>
      ))}
    </nav>
  );
}

// The frame around every signed-in page, for every role: menu, top bar and content.
// sections: null while they are loading, or [{ title, note, items: [{ to, label, icon, active, count }] }]
export default function AppShell({
  sections,
  title,
  role,
  name,
  profileTo,
  notifications,
  onDismiss,
  onLogout,
  children,
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "yes";
    } catch {
      return false;
    }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef(null);

  useEffect(() => {
    document.title = `${title} · Exsymation`;
    return () => {
      document.title = "Exsymation";
    };
  }, [title]);

  // The drawer belongs to small screens only.
  useEffect(() => {
    const wide = matchMedia("(min-width: 64rem)");
    const close = () => wide.matches && setMenuOpen(false);
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  function toggle() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(KEY, collapsed ? "no" : "yes");
    } catch {
      // It still applies until the page is closed.
    }
  }

  const person = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
        <Icon name="user" className="h-4.5 w-4.5" />
      </span>
      <span className="hidden min-w-0 max-w-44 text-left leading-tight md:block">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block truncate text-xs text-muted">{role}</span>
      </span>
    </>
  );

  return (
    <div className="min-h-screen lg:flex">
      <button
        type="button"
        onClick={() => mainRef.current.focus()}
        className="sr-only z-30 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:px-4 focus:py-2"
      >
        Skip to content
      </button>

      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface lg:flex ${
          collapsed ? "w-16" : "w-72"
        }`}
      >
        <div className={`flex h-16 shrink-0 items-center overflow-hidden ${collapsed ? "w-[52px] pl-3.5" : "px-5"}`}>
          <Logo note={collapsed ? undefined : "Department management"} />
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          {sections ? (
            <Menu sections={sections} collapsed={collapsed} />
          ) : (
            <div className="px-5">
              <Loading>{collapsed ? "" : "Loading menu…"}</Loading>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          title={collapsed ? "Expand menu" : undefined}
          className={`flex h-12 shrink-0 items-center gap-3 border-t border-line text-sm text-muted hover:bg-sunken hover:text-ink ${
            collapsed ? "justify-center" : "px-6"
          }`}
        >
          <Icon name={collapsed ? "right" : "left"} />
          {!collapsed && "Collapse menu"}
        </button>
      </aside>

      {menuOpen && (
        <Dialog
          label="Menu"
          onClose={() => setMenuOpen(false)}
          className="mr-auto h-dvh max-h-none w-80 max-w-[88vw] border-r border-line shadow-xl"
        >
          <div className="flex h-16 items-center justify-between px-5">
            <Logo note="Department management" />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              title="Close menu"
              className={`${iconButtonClass} -mr-2`}
            >
              <Icon name="close" />
            </button>
          </div>
          <div className="py-2">
            {sections ? (
              <Menu sections={sections} onOpen={() => setMenuOpen(false)} />
            ) : (
              <div className="px-5">
                <Loading>Loading menu…</Loading>
              </div>
            )}
          </div>
        </Dialog>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-surface px-3 sm:gap-3 sm:px-6">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label="Menu"
            title="Menu"
            onClick={() => setMenuOpen(true)}
            className={`${iconButtonClass} lg:hidden`}
          >
            <Icon name="menu" className="h-6 w-6" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 text-[15px] font-bold leading-tight sm:text-lg">{title}</h1>
            <p className="truncate text-xs text-muted md:hidden">{role}</p>
          </div>
          {notifications && <NotificationMenu rows={notifications} onDismiss={onDismiss} />}
          <ThemeToggle />
          {profileTo ? (
            <Link
              to={profileTo}
              aria-label={`${name}, personal profile`}
              title="Personal profile"
              className="hidden items-center gap-2.5 rounded-md p-1 hover:bg-sunken sm:flex"
            >
              {person}
            </Link>
          ) : (
            <span className="hidden items-center gap-2.5 p-1 sm:flex">{person}</span>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Logout"
            title="Logout"
            className={`${ghostButtonClass} max-sm:border-transparent max-sm:px-2`}
          >
            <Icon name="logout" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </header>
        <main
          ref={mainRef}
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
