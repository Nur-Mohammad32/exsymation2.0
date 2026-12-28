import { useState } from "react";

import Icon from "./icons.jsx";
import { inputClass, labelClass } from "./classes.js";

// The design system. Pages and panels import everything they need from here.
export * from "./classes.js";
export * from "./format.js";
export * from "./Dialog.jsx";
export { default as DataTable, SearchInput } from "./Table.jsx";
export { default as Icon } from "./icons.jsx";
export { default as ThemeToggle } from "./theme.jsx";

const TONES = {
  default: "border-line-strong bg-sunken text-ink",
  success: "border-success-line bg-success-soft text-success-ink",
  danger: "border-danger-line bg-danger-soft text-danger-ink",
  warning: "border-warning-line bg-warning-soft text-warning-ink",
  info: "border-info-line bg-info-soft text-info-ink",
};

// A short status in words. The colour only supports it.
export function Badge({ tone = "default", children }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-xs font-semibold first-letter:uppercase ${
        TONES[tone] || TONES.default
      }`}
    >
      {children}
    </span>
  );
}

const MESSAGE_ICONS = { success: "check", danger: "alert", warning: "alert", info: "info" };

export function Message({ tone = "info", role, className = "mb-4", children }) {
  if (!children) return null;
  return (
    <div role={role} className={`flex gap-2.5 rounded-md border px-3.5 py-2.5 text-sm ${TONES[tone]} ${className}`}>
      <Icon name={MESSAGE_ICONS[tone]} />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}

export const ErrorBanner = ({ children }) => (
  <Message tone="danger" role="alert">
    {children}
  </Message>
);

export const Notice = ({ children }) => (
  <Message tone="success" role="status">
    {children}
  </Message>
);

export const Warning = ({ children }) => <Message tone="warning">{children}</Message>;

export function EmptyNote({ children }) {
  return (
    <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">
      {children}
    </p>
  );
}

export function Loading({ children = "Loading…" }) {
  return (
    <p role="status" className="flex items-center gap-2.5 py-4 text-sm text-muted">
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-accent-ink motion-reduce:animate-none"
      />
      {children}
    </p>
  );
}

export function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <span className="shrink-0 text-sm text-muted">{label}</span>
      <span className="min-w-0 break-words text-right text-sm font-semibold">{value ?? "—"}</span>
    </div>
  );
}

export function Section({ title, count, action, children }) {
  return (
    <section className="mb-8 last:mb-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold">
          {title}
          {typeof count === "number" && <span className="ml-1.5 font-normal text-muted">({count})</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }) {
  return <div className={`rounded-lg border border-line bg-surface px-4 py-3 ${className}`}>{children}</div>;
}

// What a page is for, and its main action. The page title itself is in the top bar.
export function PageIntro({ children, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <p className="max-w-2xl text-[15px] text-muted">{children}</p>
      {action}
    </div>
  );
}

// A labelled form control. `children` is the control and must have the same id.
export function Field({ id, label, required = false, hint, className = "mb-4", children }) {
  return (
    <div className={className}>
      <label className={labelClass} htmlFor={id}>
        {label}
        {required ? (
          <span className="text-danger-ink" title="Required">
            {" "}
            *
          </span>
        ) : (
          <span className="font-normal text-muted"> (optional)</span>
        )}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function PasswordInput(props) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={shown ? "text" : "password"} className={`${inputClass} pr-16`} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"}
        className="absolute inset-y-1 right-1 rounded px-3 text-sm font-semibold text-accent-ink hover:bg-sunken"
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function Logo({ note }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-lg font-bold text-on-accent"
      >
        E
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-base font-bold">Exsymation</span>
        {note && <span className="block text-xs text-muted">{note}</span>}
      </span>
    </span>
  );
}
