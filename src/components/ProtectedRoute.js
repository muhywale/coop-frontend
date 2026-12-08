import React from "react";
import { isStaff, isHiddenForManagement } from "../utils/roles";

import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function ProtectedRoute({ children, adminOnly = false, superAdmin = false }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  if (loading) return <p>Loading...</p>;
  if (!user) return <Navigate to="/welcome" replace />;
  if (superAdmin && user.role !== "super_admin") return <p>Access denied.</p>;
  if (adminOnly) {
    if (!isStaff(user.role)) return <p>Access denied — admin only.</p>;
    if (user.role === "management" && isHiddenForManagement(pathname)) {
      return (
        <p className="text-gray-600">
          This page isn't available with view-only access.
        </p>
      );
    }
  }
  return children;
}
export default ProtectedRoute;
