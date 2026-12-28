const button =
  "inline-flex items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-55";

export const primaryButtonClass = `${button} border-accent bg-accent text-on-accent enabled:hover:border-accent-hover enabled:hover:bg-accent-hover`;
export const ghostButtonClass = `${button} border-line-strong bg-surface text-ink enabled:hover:bg-sunken`;
// Opens a warning first.
export const dangerGhostButtonClass = `${button} border-danger-line bg-surface text-danger-ink enabled:hover:bg-danger-soft`;
// Does it.
export const dangerButtonClass = `${button} border-danger bg-danger text-on-accent enabled:hover:border-danger-hover enabled:hover:bg-danger-hover`;
export const iconButtonClass =
  "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:bg-sunken hover:text-ink";
export const linkClass = "font-semibold text-accent-ink underline underline-offset-4 hover:no-underline";

export const inputClass =
  "w-full rounded-md border border-line-field bg-field px-3 py-2.5 text-[15px] text-ink disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted";
export const labelClass = "mb-1.5 block text-sm font-semibold";

// Buttons that choose one of a few views of the same page.
export const segmentClass = (active) =>
  `rounded-md border px-3.5 py-2 text-sm font-semibold transition-colors disabled:opacity-55 ${
    active
      ? "border-accent bg-accent-soft text-accent-ink"
      : "border-line-strong bg-surface text-muted enabled:hover:bg-sunken enabled:hover:text-ink"
  }`;
