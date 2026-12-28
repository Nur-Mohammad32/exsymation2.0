import { useId, useLayoutEffect, useRef } from "react";

import Icon from "./icons.jsx";
import { dangerButtonClass, ghostButtonClass, iconButtonClass, primaryButtonClass } from "./classes.js";
import { ErrorBanner } from "./index.jsx";

// A native modal dialog: the browser keeps the keyboard inside it, closes the top one on Escape,
// and returns to the button that opened it.
export function Dialog({ labelledBy, label, onClose, className, children }) {
  const ref = useRef(null);

  // Closed before React removes it. Otherwise the browser cannot return the focus.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      // The browser may close it by itself when Escape is pressed twice.
      onClose={(event) => {
        if (event.target === event.currentTarget && ref.current && !ref.current.open) onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`bg-surface text-ink ${className}`}
    >
      {children}
    </dialog>
  );
}

function DialogHeader({ id, title, subtitle, onClose }) {
  return (
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 id={id} className="break-words text-lg font-bold">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 break-words text-sm text-muted">{subtitle}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        title="Close"
        className={`${iconButtonClass} -mr-2 -mt-1`}
      >
        <Icon name="close" />
      </button>
    </header>
  );
}

export function Modal({ title, subtitle, onClose, children, wide = false }) {
  const id = useId();
  return (
    <Dialog
      labelledBy={id}
      onClose={onClose}
      className={`m-auto max-h-[92dvh] w-[calc(100%-2rem)] rounded-lg border border-line shadow-xl open:flex open:flex-col ${
        wide ? "sm:max-w-3xl" : "sm:max-w-lg"
      }`}
    >
      <DialogHeader id={id} title={title} subtitle={subtitle} onClose={onClose} />
      <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
    </Dialog>
  );
}

// Details of one row, opened beside the page.
export function Drawer({ title, subtitle, onClose, children }) {
  const id = useId();
  return (
    <Dialog
      labelledBy={id}
      onClose={onClose}
      className="ml-auto h-dvh max-h-none w-full max-w-xl border-l border-line shadow-xl open:flex open:flex-col"
    >
      <DialogHeader id={id} title={title} subtitle={subtitle} onClose={onClose} />
      <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
    </Dialog>
  );
}

// The buttons at the end of a form in a dialog.
export function DialogActions({ onCancel, children }) {
  return (
    <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <button type="button" onClick={onCancel} className={ghostButtonClass}>
        Cancel
      </button>
      {children}
    </div>
  );
}

// Asks before something that matters. `danger` marks what removes or closes something.
export function ConfirmDialog({
  title,
  subtitle,
  danger = false,
  confirmLabel,
  busyLabel = "Working…",
  busy = false,
  error,
  onConfirm,
  onClose,
  children,
}) {
  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <div className="flex gap-3">
        <Icon
          name={danger ? "alert" : "info"}
          className={`mt-0.5 h-6 w-6 ${danger ? "text-danger-ink" : "text-accent-ink"}`}
        />
        <div className="min-w-0 flex-1 text-[15px] text-muted">{children}</div>
      </div>
      {error && (
        <div className="mt-4">
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}
      <DialogActions onCancel={onClose}>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={danger ? dangerButtonClass : primaryButtonClass}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </DialogActions>
    </Modal>
  );
}
