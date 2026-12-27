import { Link } from "react-router-dom";

// Unread notifications.
export default function Notifications({ rows, onDismiss }) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-6" aria-label="Notifications">
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-[#b9b9c2]">Notifications</h2>
      <ul className="flex flex-col gap-2">
        {rows.slice(0, 5).map((row) => (
          <li key={row._id} className="rounded-xl border border-[#3f5a7a] bg-[#26313e] px-4 py-3 text-sm">
            <p className="font-semibold">{row.title}</p>
            <p className="mb-2 text-[#c5dcff]">{row.body}</p>
            <div className="flex gap-4">
              {row.link && row.link !== "/" && (
                <Link to={row.link} onClick={() => onDismiss(row._id)} className="underline">
                  Open
                </Link>
              )}
              <button type="button" onClick={() => onDismiss(row._id)} className="underline">
                Dismiss
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
