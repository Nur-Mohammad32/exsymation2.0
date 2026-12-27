import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";

import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import Notifications from "../components/Notifications.jsx";
import OverviewPanel from "../components/chairman/OverviewPanel.jsx";
import { Card, EmptyNote, Section, formatDate } from "../components/chairman/ui.jsx";

export default function Home() {
  const { user, roles } = useAuth();
  const { notifications, dismiss } = useOutletContext();
  const navigate = useNavigate();
  const [duties, setDuties] = useState(null);
  const [assignments, setAssignments] = useState(null);

  // Object-level data comes from /me/* — no teacher id is ever sent for identity.
  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get("/api/me/duties"), api.get("/api/me/assignments")])
      .then(([d, a]) => {
        if (cancelled) return;
        setDuties(d.data?.data || []);
        setAssignments(a.data?.data || []);
      })
      .catch(() => {
        if (cancelled) return;
        setDuties([]);
        setAssignments([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const today = new Date().setHours(0, 0, 0, 0);
  const upcoming = (duties || []).filter((duty) => new Date(duty.date) >= today);

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Welcome, {user?.name || "Teacher"}</h1>
      <Notifications rows={notifications} onDismiss={dismiss} />

      {roles.includes("chairman") && (
        <div className="mb-8">
          <OverviewPanel onNavigate={(key) => navigate(`/chairman/${key}`)} />
        </div>
      )}

      <Section title="My duties">
        <p className="mb-3 text-sm text-[#b9b9c2]">
          {duties === null || assignments === null
            ? "Loading your duties…"
            : `${duties.length} invigilation ${duties.length === 1 ? "duty" : "duties"} · ${assignments.length} examiner ${assignments.length === 1 ? "assignment" : "assignments"}`}
        </p>
        {duties !== null && upcoming.length === 0 && <EmptyNote>No upcoming invigilation duties.</EmptyNote>}
        <div className="grid gap-2 md:grid-cols-2">
          {upcoming.map((duty) => (
            <Card key={duty._id} className="text-sm">
              <p className="font-semibold">
                {duty.course?.course_code} · {duty.course?.course_name}
              </p>
              <p className="text-[#b9b9c2]">
                {formatDate(duty.date)}, {duty.time}
              </p>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
