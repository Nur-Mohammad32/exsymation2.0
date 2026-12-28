import { Link } from "react-router-dom";

import { Icon } from "./ui/index.jsx";

// One number of a dashboard, and the page behind it.
export default function StatCard({ to, icon, label, value, hint }) {
  return (
    <Link
      to={to}
      className="flex items-start gap-3 rounded-lg border border-line bg-surface p-4 transition-colors hover:border-accent-ink"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-ink">
        <Icon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-muted">{label}</span>
        <span className="block break-words text-xl font-bold">{value}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </Link>
  );
}
