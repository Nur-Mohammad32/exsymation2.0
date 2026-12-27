import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import CommitteeOverview from "../components/committee/CommitteeOverview.jsx";
import ExaminersPanel from "../components/committee/ExaminersPanel.jsx";
import ProceedingsPanel from "../components/committee/ProceedingsPanel.jsx";
import RoutinePanel from "../components/committee/RoutinePanel.jsx";
import { EmptyNote, ErrorBanner, inputClass, serverError } from "../components/chairman/ui.jsx";
import { termLabel } from "../components/chairman/semesterTerms.js";

const NAV = [
  { key: "overview", label: "Overview", Panel: CommitteeOverview },
  { key: "examiners", label: "Examiners & tabulators", Panel: ExaminersPanel },
  { key: "theory", label: "Theory routine", Panel: RoutinePanel, props: { kind: "theory" } },
  { key: "lab", label: "Lab routine", Panel: RoutinePanel, props: { kind: "lab" } },
  { key: "proceedings", label: "কার্যবিবরণী", Panel: ProceedingsPanel },
];

export default function CommitteeDashboard() {
  const { user, logout } = useAuth();
  const [committees, setCommittees] = useState(null);
  const [committeeId, setCommitteeId] = useState("");
  const [selected, setSelected] = useState("overview");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/api/committees", { params: { mine: true } });
      const rows = data.data || [];
      setCommittees(rows);
      setError("");
      // Open the committee they run first, then any active one.
      setCommitteeId((current) => {
        if (rows.some((row) => row._id === current)) return current;
        const first =
          rows.find((row) => row.permissions.canManageExam) ||
          rows.find((row) => row.status === "active") ||
          rows[0];
        return first?._id || "";
      });
    } catch (err) {
      setCommittees((current) => current || []);
      setError(serverError(err, "Could not load your exam committees"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const committee = committees?.find((row) => row._id === committeeId) || null;
  const { Panel, label, props } = NAV.find((item) => item.key === selected);

  return (
    <div className="flex min-h-screen flex-col bg-[#232329] text-[#f2f2f4] md:flex-row">
      <aside className="shrink-0 border-b border-[#45454e] bg-[#2e2e35] p-4 md:w-60 md:border-b-0 md:border-r">
        <p className="mb-4 px-2 pt-2 text-[15px] font-bold">Exsymation · Exam committee</p>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelected(item.key)}
              aria-current={selected === item.key ? "page" : undefined}
              className={`shrink-0 rounded-xl px-4 py-2.5 text-left text-[15px] font-semibold ${
                selected === item.key ? "bg-[#f2f2f4] text-[#232329]" : "text-[#b9b9c2]"
              }`}
            >
              {item.label}
            </button>
          ))}
          <Link to="/teacher" className="shrink-0 rounded-xl px-4 py-2.5 text-[15px] font-semibold text-[#b9b9c2]">
            Teacher dashboard
          </Link>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[#45454e] bg-[#2e2e35] px-6 py-4">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{label}</p>
            <p className="truncate text-sm text-[#b9b9c2]">{user?.name}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="shrink-0 rounded-xl bg-[#f2f2f4] px-4 py-2 text-sm font-semibold text-[#232329]"
          >
            Logout
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl px-6 py-8">
          <ErrorBanner>{error}</ErrorBanner>
          {committees === null ? (
            <EmptyNote>Loading your committees…</EmptyNote>
          ) : !committee ? (
            <EmptyNote>You are not on any exam committee.</EmptyNote>
          ) : (
            <>
              {committees.length > 1 && (
                <select
                  aria-label="Exam committee"
                  value={committeeId}
                  onChange={(event) => setCommitteeId(event.target.value)}
                  className={`${inputClass} mb-6`}
                >
                  {committees.map((row) => (
                    <option key={row._id} value={row._id}>
                      {row.session?.batch} · {termLabel(row.semester)} · {row.status}
                    </option>
                  ))}
                </select>
              )}
              {!committee.permissions.canManageExam && (
                <p className="mb-6 text-sm text-[#b9b9c2]">
                  {committee.status === "active"
                    ? "You can view this committee. Only its chairman can make changes."
                    : "This committee is closed. Its records are read-only."}
                </p>
              )}
              <Panel key={`${committee._id}-${selected}`} {...props} committee={committee} onChanged={load} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
