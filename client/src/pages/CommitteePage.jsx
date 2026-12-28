import { Link, Navigate, useOutletContext, useParams } from "react-router-dom";

import { RecentNotifications } from "../components/Notifications.jsx";
import Tabs from "../components/Tabs.jsx";
import CommitteeOverview from "../components/committee/CommitteeOverview.jsx";
import ExaminersPanel from "../components/committee/ExaminersPanel.jsx";
import ProceedingsPanel from "../components/committee/ProceedingsPanel.jsx";
import RoutinePanel from "../components/committee/RoutinePanel.jsx";
import { Badge, ErrorBanner, Loading, Message, linkClass, statusTone } from "../components/ui/index.jsx";
import { termLabel } from "../components/chairman/semesterTerms.js";

// The work of one committee. The main menu links to each group, and its views are tabs here. A panel stays open while
// moving between the views of its group, so nothing typed is lost.
const GROUPS = [
  { key: "overview", Panel: CommitteeOverview },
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
  const { committees, committeeError, loadCommittees, notifications, dismiss } = useOutletContext();
  const { committeeId, group: groupKey = "overview", view: viewKey } = useParams();

  if (committees === null) return <Loading>Loading your committees…</Loading>;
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
      <Link to="/committees" className={`${linkClass} text-sm`}>
        All assigned committees
      </Link>
      <div className="mb-5 mt-2 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">
          Session {committee.session?.session} – Batch {committee.session?.batch}
        </h2>
        <Badge tone={statusTone(committee.status)}>{committee.status}</Badge>
        <span className="text-sm text-muted">{termLabel(committee.semester)}</span>
      </div>
      {group.key === "overview" && <RecentNotifications rows={notifications} onDismiss={dismiss} />}
      <ErrorBanner>{committeeError}</ErrorBanner>
      {views?.length > 1 && (
        <Tabs
          label={group.label}
          items={views.map((item) => ({ to: `${base}/${group.key}/${item.key}`, label: item.label }))}
        />
      )}
      {!canManageExam && (
        <Message>
          {committee.status === "active"
            ? "You can view this committee. Only its chairman can make changes."
            : "This committee is closed. Its assignments and routines are read-only."}
        </Message>
      )}
      <Panel key={`${committee._id}-${group.key}`} view={view?.key} committee={committee} onChanged={loadCommittees} />
    </>
  );
}
