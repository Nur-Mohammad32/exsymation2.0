import { Navigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";

// Where each teacher starts. Everything else is in the menu.
export default function Landing() {
  const { roles } = useAuth();
  if (roles.includes("chairman")) return <Navigate to="/chairman" replace />;
  if (roles.includes("committee-chairman")) return <Navigate to="/committees" replace />;
  return <Navigate to="/teacher" replace />;
}
