import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  getPaymentsLedger,
  editContributionAmount,
  editRepaymentAmount,
  correctContribution,
  deleteRepayment,
  deleteMemberDayRecords,
  getProducts,
  getPaymentLayouts,
} from "../api/api";
import { getAccountTheme } from "../utils/accountColors";
import { toLocalDateString } from "../utils/dateHelper";
import { canEdit } from "../utils/roles";
import {
  CATEGORY_ORDER,
  normalizeConfig,
  layoutStorageKey,
  rememberLayout,
  pickLayout,
} from "../utils/paymentLayout";
import ExportButtons from "../components/ExportButtons";

const filterClass = "border border-gray-300 rounded-md px-3 py-2";
const money = (n) => `₦${n.toLocaleString()}`;

// On a phone, freezing several columns would leave no room for the amounts
const useCompact = () => {
  const [compact, setCompact] = useState(
    typeof window !== "undefined" && window.innerWidth < 640,
  );
  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 640);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return compact;
};

function EditableEntry({ transaction, onSave, onDelete }) {
  const [value, setValue] = useState(transaction.amount);
  return (
    <div className="flex justify-between items-center gap-2 py-2 border-b border-gray-100">
      <input
        type="number"
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="border border-gray-300 rounded-md px-2 py-1 w-32"
      />
      <div className="flex gap-2">
        <button
          onClick={() => onSave(transaction.id, value, transaction.source)}
          className="text-primary-600 text-sm hover:underline"
        >
          Save
        </button>
        <button
          onClick={() => {
            if (
              window.confirm(
                "Delete this entry entirely? This reverses its ledger impact and removes the record.",
              )
            ) {
              onDelete(transaction.id, transaction.source);
            }
          }}
          className="text-red-600 text-sm hover:underline"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

function PaymentsLedgerPage() {
  const { user } = useAuth();
  const editable = canEdit(user?.role);
  const storageKey = layoutStorageKey(user);
  const compact = useCompact();

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [correcting, setCorrecting] = useState(null);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [products, setProducts] = useState([]);
  const [layouts, setLayouts] = useState([]);
  const [layoutId, setLayoutId] = useState("standard");
  const [showAll, setShowAll] = useState(false);

  const fetchLedger = async () => {
    try {
      const res = await getPaymentsLedger(search, fromDate, toDate);
      setEntries(res.data);
      setError("");
    } catch {
      setError("Couldn't load the ledger. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, fromDate, toDate]);

  // The sheet layout chosen on Record Payment
  useEffect(() => {
    Promise.all([
      getProducts(),
      getPaymentLayouts().catch(() => ({ data: [] })),
    ])
      .then(([prodRes, layoutRes]) => {
        setProducts(prodRes.data);
        const list = Array.isArray(layoutRes.data) ? layoutRes.data : [];
        setLayouts(list);
        const chosen = pickLayout(list, storageKey);
        if (chosen) setLayoutId(String(chosen.id));
      })
      .catch(() => {});
  }, [storageKey]);

  const chooseLayout = (id) => {
    setLayoutId(id);
    setShowAll(false);
    rememberLayout(storageKey, id);
  };

  const config = useMemo(() => {
    const current = layouts.find((l) => String(l.id) === String(layoutId));
    return normalizeConfig(current ? current.config : null);
  }, [layouts, layoutId]);

  // One row per member per date, one column per account
  const grouped = useMemo(() => {
    const map = new Map();
    const labels = new Set();
    entries.forEach((r) => {
      const key = `${r.date}-${r.full_name}`;
      const label = r.product_name || r.type;
      labels.add(label);
      if (!map.has(key)) {
        map.set(key, {
          date: r.date,
          full_name: r.full_name,
          member_id: r.member_id,
          member_number: r.member_number || "",
        });
      }
      const row = map.get(key);
      row[label] = (row[label] || 0) + parseFloat(r.amount);
      if (!row[`${label}__ids`]) row[`${label}__ids`] = [];
      row[`${label}__ids`].push({
        id: r.id,
        source: r.source,
        amount: r.amount,
      });
    });
    return { rows: [...map.values()], labels: [...labels] };
  }, [entries]);

  // The columns and rows this layout shows
  const view = useMemo(() => {
    const byName = new Map(products.map((p) => [p.name, p]));
    const byId = new Map(products.map((p) => [p.id, p]));
    const rank = (label) => {
      const p = byName.get(label);
      return p ? (CATEGORY_ORDER[p.category] ?? 9) : 9;
    };
    const sortLabels = (list) =>
      [...list].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

    let columns;
    let hidden = [];
    if (config.columns) {
      const chosen = config.columns
        .map((id) => byId.get(id)?.name)
        .filter(Boolean);
      const chosenSet = new Set(chosen);
      hidden = sortLabels(grouped.labels.filter((l) => !chosenSet.has(l)));
      columns = showAll ? [...chosen, ...hidden] : chosen;
    } else {
      columns = sortLabels(grouped.labels);
    }

    const total = (row) => columns.reduce((s, c) => s + (row[c] || 0), 0);

    let rows = grouped.rows;
    let hiddenRows = 0;
    if (config.columns && !showAll) {
      rows = rows.filter((r) => total(r) > 0);
      hiddenRows = grouped.rows.length - rows.length;
    }
    const hiddenAmount =
      config.columns && !showAll
        ? grouped.rows.reduce(
            (s, r) => s + hidden.reduce((t, l) => t + (r[l] || 0), 0),
            0,
          )
        : 0;

    // Keep the dates in the order the ledger gives them; list members within each date as the layout says
    const dateRank = new Map();
    grouped.rows.forEach((r) => {
      if (!dateRank.has(r.date)) dateRank.set(r.date, dateRank.size);
    });
    const byNumber = (a, b) => {
      if (!a.member_number && !b.member_number)
        return a.full_name.localeCompare(b.full_name);
      if (!a.member_number) return 1;
      if (!b.member_number) return -1;
      return (
        a.member_number.localeCompare(b.member_number, undefined, {
          numeric: true,
        }) || a.full_name.localeCompare(b.full_name)
      );
    };
    const compare =
      config.member_order === "number"
        ? byNumber
        : (a, b) => a.full_name.localeCompare(b.full_name);
    rows = [...rows].sort(
      (a, b) => dateRank.get(a.date) - dateRank.get(b.date) || compare(a, b),
    );

    return { columns, rows, hidden, hiddenRows, hiddenAmount, total };
  }, [grouped, config, products, showAll]);

  if (loading) return <p className="text-gray-500">Loading ledger...</p>;

  const { columns, rows, total: rowTotal } = view;
  const columnTotal = (col) => rows.reduce((sum, r) => sum + (r[col] || 0), 0);
  const grandTotal = columns.reduce((sum, col) => sum + columnTotal(col), 0);
  const memberLabel = (r) =>
    config.number_style === "combined" && r.member_number
      ? `${r.member_number} — ${r.full_name}`
      : r.full_name;

  // The columns on the left. All are frozen on a computer; only Member is frozen on a phone.
  const lead = [];
  if (config.show_sn) lead.push({ key: "sn", label: "S/N", width: 3 });
  lead.push({ key: "date", label: "Date", width: 7 });
  if (config.number_style === "separate")
    lead.push({ key: "no", label: "No.", width: 5 });
  const memberCol = { key: "member", label: "Member", width: compact ? 9 : 13 };
  const ordered = compact ? [memberCol, ...lead] : [...lead, memberCol];

  let offset = 0;
  const leading = ordered.map((c) => {
    const sticky = !compact || c.key === "member";
    const col = { ...c, sticky, left: offset };
    if (sticky) offset += c.width;
    return col;
  });
  const frozenStyle = (c) =>
    c.sticky
      ? {
          left: `${c.left}rem`,
          width: `${c.width}rem`,
          minWidth: `${c.width}rem`,
          maxWidth: `${c.width}rem`,
        }
      : {};

  const leadingContent = (c, r, i) => {
    if (c.key === "sn") return i + 1;
    if (c.key === "date") return new Date(r.date).toLocaleDateString();
    if (c.key === "no") return r.member_number || "";
    return memberLabel(r);
  };

  // Export follows the same layout
  const exportColumns = [
    ...(config.show_sn ? [{ key: "sn", label: "S/N" }] : []),
    { key: "date", label: "Date" },
    ...(config.number_style === "separate"
      ? [{ key: "number", label: "No." }]
      : []),
    { key: "full_name", label: "Member" },
    ...columns.map((col) => ({ key: col, label: col })),
    { key: "total", label: "Amount Paid" },
  ];
  const exportData = rows.map((r, i) => {
    const clean = {};
    if (config.show_sn) clean.sn = i + 1;
    clean.date = new Date(r.date).toLocaleDateString();
    if (config.number_style === "separate")
      clean.number = r.member_number || "";
    clean.full_name = memberLabel(r);
    columns.forEach((col) => {
      clean[col] = r[col] || 0;
    });
    clean.total = rowTotal(r);
    return clean;
  });

  const customLayout = !!config.columns;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-2xl font-bold text-gray-900">Payments Ledger</h2>
        <ExportButtons
          data={exportData}
          columns={exportColumns}
          fileName="payments-ledger"
          title="Payments Ledger"
        />
      </div>

      <div className="flex flex-wrap gap-3 mb-3">
        <input
          placeholder="Search name or member number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${filterClass} flex-1 min-w-[200px]`}
        />
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className={filterClass}
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className={filterClass}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-3">
        <label className="text-xs text-gray-500">Sheet layout</label>
        <select
          value={layoutId}
          onChange={(e) => chooseLayout(e.target.value)}
          className={filterClass}
        >
          <option value="standard">Standard layout</option>
          {layouts.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
              {l.is_default ? " (default)" : ""}
            </option>
          ))}
        </select>
        {customLayout && (
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
            />
            Show all columns
          </label>
        )}
        {editable && (
          <Link
            to="/payment-entry"
            className="text-xs text-primary-600 hover:underline"
          >
            Change columns on Record Payment
          </Link>
        )}
      </div>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2 mb-3">
          {error}
        </p>
      )}

      {customLayout && !showAll && view.hiddenAmount > 0 && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-4 py-2 mb-3">
          ₦{view.hiddenAmount.toLocaleString()} in {view.hidden.length}{" "}
          column(s) isn't shown by this layout
          {view.hiddenRows > 0
            ? `, and ${view.hiddenRows} row(s) only have payments in those columns`
            : ""}
          . Tick “Show all columns” to see it.
        </p>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-auto max-h-[70vh]">
        <table className="w-full text-left text-sm border-separate border-spacing-0">
          <thead>
            <tr>
              {leading.map((c) => (
                <th
                  key={c.key}
                  style={frozenStyle(c)}
                  className={`sticky top-0 ${c.sticky ? "left-0 z-30" : "z-20"} bg-gray-50 text-gray-500 text-xs uppercase tracking-wide py-3 px-3 border-b border-gray-200 whitespace-nowrap`}
                >
                  {c.label}
                </th>
              ))}
              {columns.map((col) => {
                const theme = getAccountTheme(col);
                return (
                  <th
                    key={col}
                    className={`sticky top-0 z-20 py-3 px-4 whitespace-nowrap text-xs uppercase tracking-wide border-b border-gray-200 ${theme.header}`}
                  >
                    {col}
                  </th>
                );
              })}
              <th className="sticky top-0 z-20 bg-gray-50 text-gray-500 text-xs uppercase tracking-wide py-3 px-4 font-bold border-b border-gray-200 whitespace-nowrap">
                Amount Paid
              </th>
              {editable && (
                <th className="sticky top-0 z-20 bg-gray-50 py-3 px-4 border-b border-gray-200" />
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={`${row.date}-${row.full_name}`}
                className="group hover:bg-gray-50"
              >
                {leading.map((c) => (
                  <td
                    key={c.key}
                    style={frozenStyle(c)}
                    title={c.key === "member" ? row.full_name : undefined}
                    className={`py-2 px-3 border-b border-gray-50 ${
                      c.key === "member"
                        ? `font-medium break-words leading-snug ${compact ? "text-xs" : ""}`
                        : "whitespace-nowrap"
                    } ${c.sticky ? "sticky left-0 z-10 bg-white group-hover:bg-gray-50" : ""}`}
                  >
                    {leadingContent(c, row, i)}
                  </td>
                ))}
                {columns.map((col) => {
                  const value = row[col];
                  const ids = row[`${col}__ids`] || [];
                  return (
                    <td key={col} className="py-2 px-4 border-b border-gray-50">
                      {value ? (
                        editable ? (
                          <button
                            onClick={() =>
                              setCorrecting({
                                label: col,
                                ids,
                                member: row.full_name,
                                date: row.date,
                              })
                            }
                            className="hover:underline hover:text-red-600"
                          >
                            {money(value)}
                          </button>
                        ) : (
                          money(value)
                        )
                      ) : (
                        "-"
                      )}
                    </td>
                  );
                })}
                <td className="py-2 px-4 font-bold border-b border-gray-50 whitespace-nowrap">
                  {money(rowTotal(row))}
                </td>
                {editable && (
                  <td className="py-2 px-4 border-b border-gray-50">
                    <button
                      onClick={async () => {
                        const cleanDate = toLocalDateString(new Date(row.date));
                        if (
                          window.confirm(
                            `Delete ALL records for ${row.full_name} on ${new Date(row.date).toLocaleDateString()}? This reverses every transaction for this member on this date.`,
                          )
                        ) {
                          const res = await deleteMemberDayRecords(
                            row.member_id,
                            cleanDate,
                          );
                          alert(res.data.message);
                          fetchLedger();
                        }
                      }}
                      className="text-red-600 text-xs hover:underline whitespace-nowrap"
                    >
                      Delete Day
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              {leading.map((c) => (
                <td
                  key={c.key}
                  style={frozenStyle(c)}
                  className={`sticky bottom-0 ${c.sticky ? "left-0 z-30" : "z-20"} bg-gray-100 py-3 px-3 border-t-2 border-gray-300 whitespace-nowrap`}
                >
                  {c.key === "member" ? "Column Total" : ""}
                </td>
              ))}
              {columns.map((col) => (
                <td
                  key={col}
                  className="sticky bottom-0 z-20 bg-gray-100 py-3 px-4 border-t-2 border-gray-300 whitespace-nowrap"
                >
                  {money(columnTotal(col))}
                </td>
              ))}
              <td className="sticky bottom-0 z-20 bg-gray-100 py-3 px-4 border-t-2 border-gray-300 whitespace-nowrap">
                {money(grandTotal)}
              </td>
              {editable && (
                <td className="sticky bottom-0 z-20 bg-gray-100 border-t-2 border-gray-300" />
              )}
            </tr>
          </tfoot>
        </table>
      </div>

      {rows.length === 0 && (
        <p className="text-gray-500 mt-3">No payments match.</p>
      )}

      {correcting && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
          onClick={() => setCorrecting(null)}
        >
          <div
            className="bg-white rounded-lg shadow-lg p-6 w-96 max-w-[92vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold mb-2">Correct: {correcting.label}</h3>
            <p className="text-sm text-gray-500 mb-4">
              {correcting.member} —{" "}
              {new Date(correcting.date).toLocaleDateString()}
            </p>
            {correcting.ids.map((t) => (
              <EditableEntry
                key={t.id}
                transaction={t}
                onSave={async (id, newAmount, source) => {
                  if (source === "repayment") {
                    await editRepaymentAmount(id, newAmount);
                  } else {
                    await editContributionAmount(id, newAmount);
                  }
                  setCorrecting(null);
                  fetchLedger();
                }}
                onDelete={async (id, source) => {
                  if (source === "repayment") {
                    await deleteRepayment(id);
                  } else {
                    await correctContribution(id);
                  }
                  setCorrecting(null);
                  fetchLedger();
                }}
              />
            ))}
            <button
              onClick={() => setCorrecting(null)}
              className="mt-4 text-sm text-gray-500"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default PaymentsLedgerPage;
