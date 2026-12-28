import { useNavigate, useOutletContext } from "react-router-dom";

import Notifications from "../components/Notifications.jsx";
import OverviewPanel from "../components/chairman/OverviewPanel.jsx";

export default function DepartmentOverview() {
  const { notifications, dismiss } = useOutletContext();
  const navigate = useNavigate();
  return (
    <>
      <Notifications rows={notifications} onDismiss={dismiss} />
      <OverviewPanel onNavigate={(key) => navigate(`/chairman/${key}`)} />
    </>
  );
}
