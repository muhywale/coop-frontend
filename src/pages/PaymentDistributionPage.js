import React, { useState, useEffect, useCallback, useMemo, memo } from "react";
import { useAuth } from "../context/AuthContext";
import {
  getMembers,
  getProducts,
  getPaymentSchedule,
  recordBulkPayments,
  getPaymentLayouts,
  savePaymentLayout,
  deletePaymentLayout,
  setDefaultPaymentLayout,
} from "../api/api";
import { toLocalDateString } from "../utils/dateHelper";
import PaymentLayoutPanel from "../components/PaymentLayoutPanel";
import Button from "../components/ui/Button";
import LoanSplitModal from "../components/LoanSplitModal";

const EMPTY = {};
const num = (v) => parseFloat(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) =>
  `₦${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString();

const cellInput =
  "w-24 border border-gray-300 rounded px-2 py-1 text-right text-sm disabled:bg-gray-100 disabled:cursor-not-allowed";
const filterClass = "border border-gray-300 rounded-md px-3 py-2";

const GROUP_LABEL = {
  savings: "Savings",
  other: "Fees & other",
  loan: "Loan repayments",
};
const GROUP_STYLE = {
  savings: "bg-green-50 text-green-700",
  other: "bg-amber-50 text-amber-700",
  loan: "bg-red-50 text-red-700",
};
const CATEGORY_ORDER = { savings: 0, other: 1, loan: 2 };

const DEFAULT_CONFIG = {
  columns: null,
  member_order: "name",
  number_style: "combined",
  show_sn: false,
  enter_moves: "down",
};
const normalizeConfig = (cfg) => ({
  ...DEFAULT_CONFIG,
  ...(cfg || {}),
  columns: Array.isArray(cfg?.columns) ? cfg.columns : null,
});
const sameConfig = (a, b) =>
  JSON.stringify(normalizeConfig(a)) === JSON.stringify(normalizeConfig(b));

// One member row. Memoised so typing in one row doesn't re-render the rest.
const MemberRow = memo(function MemberRow({
  member,
  rowIndex,
  columns,
  values,
  onChange,
  view,
  splits,
  onSplit,
}) {
  const rowTotal = columns.reduce((s, c) => s + num(values[c.id]), 0);

  // Enter moves like a spreadsheet: down to the next member, or across to the next column
  const handleKeyDown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const colIndex = Number(e.target.dataset.index);
    const find = (row, col) =>
      document.querySelector(
        `input[data-row="${row}"][data-index="${col}"]:not(:disabled)`,
      );

    if (view.enter_moves === "right") {
      for (let r = rowIndex; r <= rowIndex + 1; r++) {
        for (
          let c = r === rowIndex ? colIndex + 1 : 0;
          c < columns.length;
          c++
        ) {
          const next = find(r, c);
          if (next) {
            next.focus();
            next.select?.();
            return;
          }
        }
      }
    } else {
      const next = find(rowIndex + 1, colIndex);
      if (next) {
        next.focus();
        next.select?.();
      }
    }
  };

  return (
    <tr className="border-b border-gray-50 hover:bg-gray-50">
      <td className="py-1 px-3 text-sm whitespace-nowrap sticky left-0 bg-white">
        <div className="flex items-center gap-3">
          {view.show_sn && (
            <span className="w-8 text-xs text-gray-400">{rowIndex + 1}</span>
          )}
          {view.number_style === "separate" && (
            <span className="w-16 text-gray-600">
              {member.member_number || ""}
            </span>
          )}
          <span>
            {view.number_style === "combined" && member.member_number
              ? `${member.member_number} — `
              : ""}
            {member.full_name}
          </span>
        </div>
      </td>
      {columns.map((c, index) => (
        <td key={c.id} className="py-1 px-2">
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="0.01"
              min="0"
              disabled={!c.linked_account_id}
              data-row={rowIndex}
              data-index={index}
              value={values[c.id] ?? ""}
              onChange={(e) => onChange(member.id, c.id, e.target.value)}
              onKeyDown={handleKeyDown}
              onWheel={(e) => e.target.blur()}
              className={cellInput}
            />
            {c.category === "loan" && c.linked_account_id && (
              <button
                type="button"
                onClick={() => onSplit(member, c)}
                title="Split between this member's running loans"
                className={`text-xs px-1 rounded ${splits[c.id] ? "bg-indigo-100 text-indigo-700" : "text-gray-400 hover:text-indigo-600"}`}
              >
                ⇄{splits[c.id] ? splits[c.id].length : ""}
              </button>
            )}
          </div>
        </td>
      ))}
      <td className="py-1 px-3 text-right font-medium whitespace-nowrap">
        {rowTotal > 0 ? money(round2(rowTotal)) : "-"}
      </td>
    </tr>
  );
});

function PaymentDistributionPage() {
  const { user } = useAuth();
  const storageKey = `payment-layout-${user?.cooperative_id || "x"}`;

  const [members, setMembers] = useState([]);
  const [products, setProducts] = useState([]);
  const [rowValues, setRowValues] = useState({});
  const [loading, setLoading] = useState(true);

  const [layouts, setLayouts] = useState([]);
  const [layoutId, setLayoutId] = useState("standard");
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [panelOpen, setPanelOpen] = useState(false);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [layoutMessage, setLayoutMessage] = useState(null);

  const [date, setDate] = useState(toLocalDateString(new Date()));
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [onlyEntered, setOnlyEntered] = useState(false);
  const [fillPeriod, setFillPeriod] = useState("month");
  const [filling, setFilling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const [splits, setSplits] = useState({}); // { memberId: { productId: [{ loan_id, amount }] } }
  const [splitFor, setSplitFor] = useState(null);
  const openSplit = useCallback(
    (member, product) => setSplitFor({ member, product }),
    [],
  );

  const applySplit = (list, sum) => {
    const { member, product } = splitFor;
    setSplits((prev) => {
      const next = { ...prev, [member.id]: { ...(prev[member.id] || {}) } };
      if (list && list.length > 0) next[member.id][product.id] = list;
      else delete next[member.id][product.id];
      return next;
    });
    if (list && list.length > 0) {
      setRowValues((prev) => ({
        ...prev,
        [member.id]: { ...(prev[member.id] || {}), [product.id]: String(sum) },
      }));
    }
    setSplitFor(null);
  };

  const remember = (value) => {
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      /* storage can be unavailable */
    }
  };

  useEffect(() => {
    Promise.all([
      getMembers(),
      getProducts(),
      getPaymentLayouts().catch(() => ({ data: [] })),
    ])
      .then(([memRes, prodRes, layoutRes]) => {
        setMembers(memRes.data.filter((m) => m.status === "active"));
        setProducts(prodRes.data);

        const list = Array.isArray(layoutRes.data) ? layoutRes.data : [];
        setLayouts(list);

        let remembered = null;
        try {
          remembered = localStorage.getItem(storageKey);
        } catch {
          /* ignore */
        }
        const chosen =
          remembered === "standard"
            ? null
            : list.find((l) => String(l.id) === remembered) ||
              list.find((l) => l.is_default) ||
              null;
        if (chosen) {
          setLayoutId(String(chosen.id));
          setConfig(normalizeConfig(chosen.config));
        }
      })
      .catch(() =>
        setMessage({ text: "Failed to load members and products", ok: false }),
      )
      .finally(() => setLoading(false));
  }, [storageKey]);

  const applyLayout = (id, list = layouts) => {
    const found = list.find((l) => String(l.id) === String(id));
    if (id === "standard" || !found) {
      setLayoutId("standard");
      setConfig(DEFAULT_CONFIG);
      remember("standard");
      return;
    }
    setLayoutId(String(found.id));
    setConfig(normalizeConfig(found.config));
    remember(String(found.id));
  };

  const currentLayout =
    layouts.find((l) => String(l.id) === String(layoutId)) || null;
  const savedConfig = currentLayout
    ? normalizeConfig(currentLayout.config)
    : DEFAULT_CONFIG;
  const dirty = !sameConfig(config, savedConfig);

  const runLayoutAction = async (action, success) => {
    setLayoutBusy(true);
    setLayoutMessage(null);
    try {
      const res = await action();
      setLayoutMessage({ text: success, ok: true });
      return res;
    } catch (err) {
      setLayoutMessage({
        text: err.response?.data?.error || "Couldn't save the layout.",
        ok: false,
      });
      return null;
    } finally {
      setLayoutBusy(false);
    }
  };

  const handleSaveAs = async (name) => {
    const res = await runLayoutAction(
      () => savePaymentLayout({ name, config }),
      "Layout saved.",
    );
    if (!res) return false;
    setLayouts(res.data.layouts);
    applyLayout(res.data.id, res.data.layouts);
    return true;
  };

  const handleUpdate = async () => {
    const res = await runLayoutAction(
      () => savePaymentLayout({ name: currentLayout.name, config }),
      "Layout updated.",
    );
    if (res) {
      setLayouts(res.data.layouts);
      applyLayout(res.data.id, res.data.layouts);
    }
  };

  const handleDeleteLayout = async () => {
    if (!window.confirm(`Delete the layout “${currentLayout.name}”?`)) return;
    const res = await runLayoutAction(
      () => deletePaymentLayout(currentLayout.id),
      "Layout deleted.",
    );
    if (res) {
      setLayouts(res.data.layouts);
      applyLayout("standard", res.data.layouts);
    }
  };

  const handleMakeDefault = async (id) => {
    const res = await runLayoutAction(
      () => setDefaultPaymentLayout(id),
      id === "none"
        ? "The standard layout is now the default."
        : "This layout is now the default.",
    );
    if (res) setLayouts(res.data.layouts);
  };

  // Every payment account, in the standard order: savings, then fees, then loan repayments
  const allColumns = useMemo(
    () =>
      products
        .filter((p) => CATEGORY_ORDER[p.category] !== undefined)
        .sort(
          (a, b) =>
            CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] ||
            a.name.localeCompare(b.name),
        ),
    [products],
  );

  // The columns the chosen layout shows, in its order
  const columns = useMemo(() => {
    if (!config.columns) return allColumns;
    const byId = new Map(allColumns.map((p) => [p.id, p]));
    return config.columns.map((id) => byId.get(id)).filter(Boolean);
  }, [allColumns, config.columns]);

  // Group labels only make sense in the standard order
  const groups = useMemo(() => {
    if (config.columns) return [];
    const result = [];
    columns.forEach((c) => {
      const last = result[result.length - 1];
      if (last && last.category === c.category) last.count++;
      else result.push({ category: c.category, count: 1 });
    });
    return result;
  }, [columns, config.columns]);

  const sortedMembers = useMemo(() => {
    const list = [...members];
    if (config.member_order === "number") {
      list.sort((a, b) => {
        const an = a.member_number || "";
        const bn = b.member_number || "";
        if (!an && !bn) return a.full_name.localeCompare(b.full_name);
        if (!an) return 1;
        if (!bn) return -1;
        return (
          an.localeCompare(bn, undefined, { numeric: true }) ||
          a.full_name.localeCompare(b.full_name)
        );
      });
    } else {
      list.sort((a, b) => a.full_name.localeCompare(b.full_name));
    }
    return list;
  }, [members, config.member_order]);

  const view = useMemo(
    () => ({
      number_style: config.number_style,
      show_sn: config.show_sn,
      enter_moves: config.enter_moves,
    }),
    [config.number_style, config.show_sn, config.enter_moves],
  );

  const updateCell = useCallback((memberId, productId, value) => {
    setRowValues((prev) => ({
      ...prev,
      [memberId]: { ...(prev[memberId] || {}), [productId]: value },
    }));
    setSplits((prev) => {
      if (!prev[memberId] || !prev[memberId][productId]) return prev;
      const next = { ...prev, [memberId]: { ...prev[memberId] } };
      delete next[memberId][productId];
      return next;
    });
  }, []);

  // Amounts count whether or not their column is currently shown, so nothing is ever dropped silently
  const hasEntry = (memberId) =>
    allColumns.some((c) => num(rowValues[memberId]?.[c.id]) > 0);

  const columnTotals = useMemo(() => {
    const totals = {};
    allColumns.forEach((c) => {
      totals[c.id] = 0;
    });
    Object.values(rowValues).forEach((row) => {
      allColumns.forEach((c) => {
        totals[c.id] += num(row[c.id]);
      });
    });
    return totals;
  }, [rowValues, allColumns]);

  const grandTotal = round2(
    Object.values(columnTotals).reduce((s, v) => s + v, 0),
  );
  const shownIdSet = new Set(columns.map((c) => c.id));
  const hiddenTotal = round2(
    allColumns.reduce(
      (s, c) => (shownIdSet.has(c.id) ? s : s + columnTotals[c.id]),
      0,
    ),
  );
  const enteredCount = sortedMembers.filter((m) => hasEntry(m.id)).length;

  // Members currently shown, after the search box (used to fill just the people you searched for)
  const shownIds = () => {
    const q = search.trim().toLowerCase();
    return new Set(
      sortedMembers
        .filter(
          (m) =>
            m.full_name.toLowerCase().includes(q) ||
            (m.member_number || "").toLowerCase().includes(q),
        )
        .map((m) => m.id),
    );
  };

  // Pre-fill what is still owed for the week/month containing the chosen date, in the columns you can see
  const handleFill = async () => {
    setFilling(true);
    setMessage(null);
    try {
      const res = await getPaymentSchedule(fillPeriod, date);
      const next = { ...rowValues };
      let filled = 0;
      const only = search.trim() ? shownIds() : null;

      res.data.rows.forEach((r) => {
        if (only && !only.has(r.member_id)) return;
        const memberVals = { ...(next[r.member_id] || {}) };
        let changed = false;
        res.data.columns.forEach((c) => {
          const item = r.items[c.key];
          if (!item) return;
          const remaining = round2(item.expected - item.paid);
          if (remaining <= 0) return;
          const productId = Number(c.key.split("_")[1]);
          const col = columns.find((x) => x.id === productId);
          if (!col || !col.linked_account_id) return;
          if (num(memberVals[productId]) === 0) {
            memberVals[productId] = String(remaining);
            changed = true;
            filled++;
          }
        });
        if (changed) next[r.member_id] = memberVals;
      });

      setRowValues(next);
      setMessage({
        text: `Filled ${filled} amount(s) still owed${only ? ` for the ${only.size} member(s) shown` : ""} for the ${fillPeriod === "week" ? "week" : "month"} of ${fmtDate(date)}. Check and adjust before saving.`,
        ok: true,
      });
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Could not load the schedule",
        ok: false,
      });
    } finally {
      setFilling(false);
    }
  };

  const handleSave = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      alert("Choose a valid date");
      return;
    }

    const entries = [];
    sortedMembers.forEach((m) => {
      const amounts = {};
      allColumns.forEach((c) => {
        const v = num(rowValues[m.id]?.[c.id]);
        if (v > 0) amounts[c.id] = v;
      });
      if (Object.keys(amounts).length > 0) {
        const entry = { member_id: m.id, amounts };
        const used = {};
        Object.entries(splits[m.id] || {}).forEach(([pid, list]) => {
          if (amounts[pid]) used[pid] = list;
        });
        if (Object.keys(used).length > 0) entry.loan_split = used;
        entries.push(entry);
      }
    });
    if (entries.length === 0) {
      alert("Enter at least one amount first");
      return;
    }

    if (
      !window.confirm(
        `Record payments for ${entries.length} member(s) totalling ${money(grandTotal)}, dated ${fmtDate(date)}?`,
      )
    )
      return;

    setSaving(true);
    setMessage(null);
    try {
      const res = await recordBulkPayments({ date, notes, entries });
      const savedIds = new Set(res.data.saved_member_ids);

      // Clear saved rows so a second click can't post them twice; failed rows stay for fixing
      setRowValues((prev) => {
        const next = { ...prev };
        savedIds.forEach((id) => {
          delete next[id];
        });
        return next;
      });
      setSplits((prev) => {
        const next = { ...prev };
        savedIds.forEach((id) => {
          delete next[id];
        });
        return next;
      });

      const skipped = res.data.skipped || [];
      setMessage({ text: res.data.message, ok: skipped.length === 0, skipped });
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Failed to record payments",
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-gray-500">Loading...</p>;

  const q = search.trim().toLowerCase();
  const visibleMembers = sortedMembers.filter((m) => {
    if (
      q &&
      !(
        m.full_name.toLowerCase().includes(q) ||
        (m.member_number || "").toLowerCase().includes(q)
      )
    )
      return false;
    if (onlyEntered && !hasEntry(m.id)) return false;
    return true;
  });

  const saveButton = (
    <Button onClick={handleSave} disabled={saving || enteredCount === 0}>
      {saving
        ? "Recording..."
        : `Record ${enteredCount} member(s) · ${money(grandTotal)}`}
    </Button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-bold">Record Payments</h2>
        {saveButton}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs text-gray-500 block">Sheet layout</label>
          <div className="flex items-center gap-2">
            <select
              value={layoutId}
              onChange={(e) => applyLayout(e.target.value)}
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
            <Button
              variant="secondary"
              onClick={() => setPanelOpen(!panelOpen)}
            >
              {panelOpen ? "Hide columns" : "Columns..."}
            </Button>
            {dirty && (
              <span className="text-xs text-amber-700">Unsaved changes</span>
            )}
          </div>
        </div>
      </div>

      {panelOpen && (
        <PaymentLayoutPanel
          products={allColumns}
          config={config}
          onChange={setConfig}
          layouts={layouts}
          layoutId={layoutId}
          dirty={dirty}
          busy={layoutBusy}
          message={layoutMessage}
          onSaveAs={handleSaveAs}
          onUpdate={handleUpdate}
          onDelete={handleDeleteLayout}
          onMakeDefault={handleMakeDefault}
          onClose={() => setPanelOpen(false)}
        />
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs text-gray-500 block">Payment date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={filterClass}
          />
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="text-xs text-gray-500 block">
            Note (optional, applies to savings and fees)
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={`${filterClass} w-full`}
          />
        </div>
        <div className="flex items-end gap-2">
          <select
            value={fillPeriod}
            onChange={(e) => setFillPeriod(e.target.value)}
            className={filterClass}
          >
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>
          <Button variant="secondary" onClick={handleFill} disabled={filling}>
            {filling
              ? "Filling..."
              : search.trim()
                ? "Fill expected for members shown"
                : "Fill expected from schedule"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          placeholder="Search by name or member number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${filterClass} flex-1 min-w-[200px]`}
        />
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={onlyEntered}
            onChange={(e) => setOnlyEntered(e.target.checked)}
          />
          Show only members with amounts
        </label>
        <span className="text-xs text-gray-500">
          {visibleMembers.length} of {sortedMembers.length} members
        </span>
      </div>

      {hiddenTotal > 0 && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-4 py-2">
          {money(hiddenTotal)} is entered in columns this layout hides. It will
          still be recorded when you save.
        </p>
      )}

      {message && (
        <div
          className={`text-sm rounded-md px-4 py-2 border ${message.ok ? "text-green-700 bg-green-50 border-green-200" : "text-red-700 bg-red-50 border-red-200"}`}
        >
          <p>{message.text}</p>
          {message.skipped?.length > 0 && (
            <ul className="list-disc pl-5 mt-1">
              {message.skipped.map((s, i) => (
                <li key={i}>
                  <strong>{s.member}</strong>: {s.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-auto max-h-[68vh]">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10">
            {groups.length > 0 && (
              <tr>
                <th className="bg-gray-50 sticky left-0" />
                {groups.map((g) => (
                  <th
                    key={g.category}
                    colSpan={g.count}
                    className={`py-1 px-2 text-xs font-semibold uppercase text-center ${GROUP_STYLE[g.category]}`}
                  >
                    {GROUP_LABEL[g.category]}
                  </th>
                ))}
                <th className="bg-gray-50" />
              </tr>
            )}
            <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide border-b border-gray-200">
              <th className="py-2 px-3 sticky left-0 bg-gray-50">
                <div className="flex items-center gap-3">
                  {config.show_sn && <span className="w-8">S/N</span>}
                  {config.number_style === "separate" && (
                    <span className="w-16">No.</span>
                  )}
                  <span>Member</span>
                </div>
              </th>
              {columns.map((c) => (
                <th
                  key={c.id}
                  className="py-2 px-2 whitespace-nowrap text-right"
                >
                  {c.name}
                  {!c.linked_account_id && (
                    <span
                      className="ml-1 text-red-500"
                      title="Not linked to a ledger account — link it on the Products page first"
                    >
                      ⚠
                    </span>
                  )}
                </th>
              ))}
              <th className="py-2 px-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {visibleMembers.map((m, i) => (
              <MemberRow
                key={m.id}
                member={m}
                rowIndex={i}
                columns={columns}
                values={rowValues[m.id] || EMPTY}
                onChange={updateCell}
                view={view}
                splits={splits[m.id] || EMPTY}
                onSplit={openSplit}
              />
            ))}
          </tbody>
          <tfoot className="sticky bottom-0">
            <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
              <td className="py-2 px-3 sticky left-0 bg-gray-100">
                Column total
              </td>
              {columns.map((c) => (
                <td
                  key={c.id}
                  className="py-2 px-2 text-right whitespace-nowrap"
                >
                  {columnTotals[c.id] > 0
                    ? money(round2(columnTotals[c.id]))
                    : "-"}
                </td>
              ))}
              <td className="py-2 px-3 text-right whitespace-nowrap">
                {money(grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div>{saveButton}</div>
      {splitFor && (
        <LoanSplitModal
          member={splitFor.member}
          product={splitFor.product}
          total={rowValues[splitFor.member.id]?.[splitFor.product.id] || ""}
          existing={splits[splitFor.member.id]?.[splitFor.product.id] || null}
          onApply={applySplit}
          onClose={() => setSplitFor(null)}
        />
      )}
    </div>
  );
}

export default PaymentDistributionPage;
