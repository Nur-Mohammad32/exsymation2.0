import { NavLink } from "react-router-dom";

// Links to the views of one page.
export default function Tabs({ label, items }) {
  return (
    <nav aria-label={label} className="mb-6 flex flex-wrap gap-2">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end
          className={({ isActive }) =>
            `rounded-full border px-4 py-2 text-sm font-semibold ${
              isActive
                ? "border-[#f2f2f4] bg-[#34333c] text-[#f2f2f4]"
                : "border-[#45454e] text-[#b9b9c2]"
            }`
          }
        >
          {item.label}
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
