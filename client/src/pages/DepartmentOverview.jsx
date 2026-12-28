import { useOutletContext } from "react-router-dom";

import { RecentNotifications } from "../components/Notifications.jsx";
import OverviewPanel from "../components/chairman/OverviewPanel.jsx";

export default function DepartmentOverview() {
  const { notifications, dismiss } = useOutletContext();
  return (
    <>
      <RecentNotifications rows={notifications} onDismiss={dismiss} />
      <OverviewPanel />
    </>
  );
}
