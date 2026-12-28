import { Navigate, useOutletContext } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import { Loading } from "../components/ui/index.jsx";

// Where each teacher starts. Everything else is in the menu.
export default function Landing() {
  const { roles } = useAuth();
  const { committees } = useOutletContext();
  if (roles.includes("chairman")) return <Navigate to="/chairman" replace />;
  if (roles.includes("committee-chairman")) {
    if (committees === null) return <Loading>Loading your exam committee…</Loading>;
    const own = committees.find((row) => row.permissions.canManageExam);
    return <Navigate to={own ? `/committees/${own._id}` : "/committees"} replace />;
  }
  return <Navigate to="/teacher" replace />;
}
