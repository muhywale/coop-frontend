// Shared by Record Payment and the Payments Ledger, so both follow the same sheet layout
export const CATEGORY_ORDER = { savings: 0, other: 1, loan: 2 };

export const DEFAULT_CONFIG = {
  columns: null,
  member_order: "name",
  number_style: "combined",
  show_sn: false,
  enter_moves: "down",
};

export const normalizeConfig = (cfg) => ({
  ...DEFAULT_CONFIG,
  ...(cfg || {}),
  columns: Array.isArray(cfg?.columns) ? cfg.columns : null,
});

export const layoutStorageKey = (user) =>
  `payment-layout-${user?.cooperative_id || "x"}`;

export const rememberLayout = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage can be unavailable */
  }
};

// Your last choice on this computer, else the cooperative's default, else the standard layout (null)
export const pickLayout = (list, key) => {
  let remembered = null;
  try {
    remembered = localStorage.getItem(key);
  } catch {
    /* ignore */
  }
  if (remembered === "standard") return null;
  return (
    list.find((l) => String(l.id) === remembered) ||
    list.find((l) => l.is_default) ||
    null
  );
};
