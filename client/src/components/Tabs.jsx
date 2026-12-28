import { NavLink } from "react-router-dom";

// Links to the views of one page.
export default function Tabs({ label, items }) {
  return (
    <nav aria-label={label} className="mb-6 flex flex-wrap gap-x-6 border-b border-line">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end
          className={({ isActive }) =>
            `-mb-px border-b-2 px-1 py-2.5 text-sm font-semibold ${
              isActive
                ? "border-accent-ink text-accent-ink"
                : "border-transparent text-muted hover:border-line-strong hover:text-ink"
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
