import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { Icon, iconButtonClass, linkClass } from "./ui/index.jsx";

function Rows({ rows, onDismiss, onOpen }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row._id} className="px-4 py-3 text-sm">
          <p className="font-semibold">{row.title}</p>
          <p className="text-muted">{row.body}</p>
          <div className="mt-1.5 flex gap-5">
            {row.link && row.link !== "/" && (
              <Link
                to={row.link}
                onClick={() => {
                  onDismiss(row._id);
                  onOpen?.();
                }}
                className={linkClass}
              >
                Open
              </Link>
            )}
            <button type="button" onClick={() => onDismiss(row._id)} className={linkClass}>
              Mark as read
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

// The bell in the top bar.
export default function NotificationMenu({ rows, onDismiss }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const label = rows.length ? `Notifications, ${rows.length} new` : "Notifications";

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => !ref.current.contains(event.target) && setOpen(false);
    const escape = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      ref.current.querySelector("button").focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={ref} className="sm:relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={iconButtonClass}
      >
        <Icon name="bell" />
        {rows.length > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 min-w-4.5 rounded-full bg-accent px-1 text-center text-xs font-bold text-on-accent"
          >
            {rows.length > 9 ? "9+" : rows.length}
          </span>
        )}
      </button>
      {open && (
        <section
          aria-label="Notifications"
          className="absolute inset-x-3 top-full mt-1 max-h-[70vh] overflow-y-auto rounded-lg border border-line bg-surface shadow-lg sm:left-auto sm:right-0 sm:w-96"
        >
          <h2 className="border-b border-line px-4 py-3 text-sm font-bold">Notifications</h2>
          {rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">No new notifications.</p>
          ) : (
            <Rows rows={rows} onDismiss={onDismiss} onOpen={() => setOpen(false)} />
          )}
        </section>
      )}
    </div>
  );
}

// The newest ones, at the top of a dashboard.
export function RecentNotifications({ rows, onDismiss }) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-8 rounded-lg border border-info-line bg-surface" aria-label="New notifications">
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-base font-bold">
        <Icon name="bell" className="h-5 w-5 text-accent-ink" />
        New notifications
      </h2>
      <Rows rows={rows.slice(0, 3)} onDismiss={onDismiss} />
      {rows.length > 3 && (
        <p className="border-t border-line px-4 py-2.5 text-sm text-muted">
          {rows.length - 3} more under the bell at the top of the page.
        </p>
      )}
    </section>
  );
}
