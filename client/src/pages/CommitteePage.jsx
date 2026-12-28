import { Link, Navigate, useOutletContext, useParams } from "react-router-dom";

import Tabs from "../components/Tabs.jsx";
import CommitteeOverview from "../components/committee/CommitteeOverview.jsx";
import ExaminersPanel from "../components/committee/ExaminersPanel.jsx";
import ProceedingsPanel from "../components/committee/ProceedingsPanel.jsx";
import RoutinePanel from "../components/committee/RoutinePanel.jsx";
import { Badge, EmptyNote, ErrorBanner, statusTone } from "../components/chairman/ui.jsx";
import { termLabel } from "../components/chairman/semesterTerms.js";

// The work of one committee: groups, each with its own views. A panel stays open while
// moving between the views of its group, so nothing typed is lost.
const GROUPS = [
  { key: "overview", label: "Overview", Panel: CommitteeOverview },
  {
    key: "assignments",
    label: "Committee Assignments",
    Panel: ExaminersPanel,
    views: [
      { key: "second-examiner", label: "Second Examiner" },
      { key: "third-examiner", label: "Third Examiner" },
      { key: "tabulators", label: "Tabulators" },
    ],
  },
  {
    key: "routine",
    label: "Routine Management",
    Panel: RoutinePanel,
    views: [
      { key: "generate", label: "Generate Exam Routine" },
      { key: "publish", label: "Publish Exam Routine" },
    ],
    // Members only read it.
    memberViews: [{ key: "generate", label: "Exam Routine" }],
  },
  {
    key: "minutes",
    label: "Meeting Minutes (কার্যবিবরণী)",
    Panel: ProceedingsPanel,
    views: [
      { key: "generate", label: "Generate" },
      { key: "preview", label: "Preview PDF" },
      { key: "send", label: "Send" },
    ],
    chairmanOnly: true,
  },
];

export default function CommitteePage() {
  const { committees, committeeError, loadCommittees } = useOutletContext();
  const { committeeId, group: groupKey = "overview", view: viewKey } = useParams();

  if (committees === null) return <EmptyNote>Loading your committees…</EmptyNote>;
  const committee = committees.find((row) => row._id === committeeId);
  if (!committee) return <Navigate to="/committees" replace />;

  const { isCommitteeChairman, canManageExam } = committee.permissions;
  const base = `/committees/${committee._id}`;
  const groups = GROUPS.filter((item) => isCommitteeChairman || !item.chairmanOnly);
  const group = groups.find((item) => item.key === groupKey);
  if (!group) return <Navigate to={base} replace />;
  const views = (!isCommitteeChairman && group.memberViews) || group.views;
  const view = views?.find((item) => item.key === viewKey);
  if (views && !view) return <Navigate to={`${base}/${group.key}/${views[0].key}`} replace />;
  const { Panel } = group;

  return (
    <>
      <Link to="/committees" className="text-sm text-[#b9b9c2] underline">
        All exam committees
      </Link>
      <div className="mb-5 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">
          Session {committee.session?.session} – Batch {committee.session?.batch}
        </h1>
        <Badge tone={statusTone(committee.status)}>{committee.status}</Badge>
        <span className="text-sm text-[#b9b9c2]">{termLabel(committee.semester)}</span>
      </div>
      <ErrorBanner>{committeeError}</ErrorBanner>
      <Tabs
        label="Committee work"
        items={groups.map((item) => ({
          to: item.key === "overview" ? base : `${base}/${item.key}`,
          label: item.label,
          nested: item.key !== "overview",
        }))}
      />
      {views?.length > 1 && (
        <Tabs
          sub
          label={group.label}
          items={views.map((item) => ({ to: `${base}/${group.key}/${item.key}`, label: item.label }))}
        />
      )}
      {!canManageExam && (
        <p className="mb-6 text-sm text-[#b9b9c2]">
          {committee.status === "active"
            ? "You can view this committee. Only its chairman can make changes."
            : "This committee is closed. Its assignments and routines are read-only."}
        </p>
      )}
      <Panel
        key={`${committee._id}-${group.key}`}
        view={view?.key}
        committee={committee}
        onChanged={loadCommittees}
      />
    </>
  );
}
