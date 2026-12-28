import { NavLink } from "react-router-dom";

// Links to the pages of one area. `sub` is the smaller, second level.
export default function Tabs({ label, items, sub = false }) {
  const look = (active) => {
    if (sub) {
      return active
        ? "rounded-full border-[#f2f2f4] bg-[#34333c] text-[#f2f2f4]"
        : "rounded-full border-[#45454e] text-[#b9b9c2]";
    }
    return active
      ? "rounded-xl border-[#f2f2f4] bg-[#f2f2f4] text-[#232329]"
      : "rounded-xl border-transparent text-[#b9b9c2]";
  };
  return (
    <nav
      aria-label={label}
      className={`mb-6 flex flex-wrap gap-2 ${sub ? "" : "rounded-2xl border border-[#45454e] bg-[#2e2e35] p-2"}`}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={!item.nested}
          className={({ isActive }) =>
            `flex items-center gap-2 border px-4 py-2 text-sm font-semibold ${look(isActive)}`
          }
        >
          {item.label}
          <NewCount value={item.count} />
        </NavLink>
      ))}
    </nav>
  );
}

export function NewCount({ value }) {
  if (!value) return null;
  return (
    <span className="rounded-full bg-[#c5dcff] px-2 text-xs font-bold text-[#26313e]">
      {value}
      <span className="sr-only"> new</span>
    </span>
  );
}
