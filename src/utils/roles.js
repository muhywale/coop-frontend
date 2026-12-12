// Admin and management both use the staff area; only admin can change things
export const isStaff = (role) =>
  ["admin", "super_admin", "management"].includes(role);
export const canEdit = (role) => ["admin", "super_admin"].includes(role);

// Pages that exist to enter or change things, or that show admin-only information
const HIDDEN_FOR_MANAGEMENT = [
  "/payment-entry",
  "/member-payment",
  "/withdrawal",
  "/journal-entry",
  "/excel-import",
  "/bank-loan-import",
  "/carry-forward",
  "/passbook",
  "/requests",
  "/setup",
  "/settings",
  "/notices",
  "/request-rules",
  "/fine-rules",
  "/loan-form-fees",
  "/member-dues",
  "/users",
  "/backup",
  "/activity-log",
  "/compare-excel",
];

export const isHiddenForManagement = (path) =>
  HIDDEN_FOR_MANAGEMENT.some((p) => path === p || path.startsWith(`${p}/`));
