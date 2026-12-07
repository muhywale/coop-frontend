import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  getProducts,
  getMemberStatus,
  getPaymentSchedule,
  recordBulkPayments,
} from "../api/api";
import { toLocalDateString } from "../utils/dateHelper";
import MemberSearchSelect from "../components/MemberSearchSelect";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";

const num = (v) => parseFloat(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) =>
  `₦${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString();
const daysAgo = (s) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today - new Date(`${s}T00:00:00`)) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 60) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months < 24
    ? `${months} months ago`
    : `${Math.floor(months / 12)} years ago`;
};

const inputClass = "border border-gray-300 rounded-md px-3 py-2 text-sm";
const CATEGORY_ORDER = { savings: 0, other: 1, loan: 2 };
const GROUP_LABEL = {
  savings: "Savings and payment lines",
  other: "Fees and other",
  loan: "Loan repayments",
};
const KIND_LABEL = {
  payment: "Payment",
  repayment: "Loan repayment",
  withdrawal: "Withdrawal",
};

function MemberPaymentPage() {
  const [products, setProducts] = useState([]);
  const [memberId, setMemberId] = useState("");
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [date, setDate] = useState(toLocalDateString(new Date()));
  const [period, setPeriod] = useState("month");
  const [notes, setNotes] = useState("");
  const [amounts, setAmounts] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    getProducts()
      .then((res) => setProducts(res.data))
      .catch(() =>
        setMessage({ text: "Couldn't load the products.", ok: false }),
      );
  }, []);

  const loadStatus = useCallback((id) => {
    setStatusLoading(true);
    return getMemberStatus(id)
      .then((res) => setStatus(res.data))
      .catch(() =>
        setMessage({
          text: "Couldn't load this member's balances.",
          ok: false,
        }),
      )
      .finally(() => setStatusLoading(false));
  }, []);

  const loadSchedule = useCallback(
    (id) =>
      getPaymentSchedule(period, date)
        .then((res) => {
          const row =
            res.data.rows.find((r) => r.member_id === Number(id)) || null;
          setSchedule({
            row,
            columns: res.data.columns,
            start: res.data.periodStart,
            end: res.data.periodEnd,
          });
        })
        .catch(() => setSchedule(null)),
    [period, date],
  );

  // Choosing someone shows their position straight away
  useEffect(() => {
    setStatus(null);
    setSchedule(null);
    setAmounts({});
    setMessage(null);
    if (memberId) loadStatus(memberId);
  }, [memberId, loadStatus]);

  useEffect(() => {
    if (memberId) loadSchedule(memberId);
  }, [memberId, loadSchedule]);

  const entryProducts = useMemo(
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

  const savingsInfo = useMemo(() => {
    const map = {};
    (status?.savings || []).forEach((s) => {
      map[s.product_id] = s;
    });
    return map;
  }, [status]);

  const otherInfo = useMemo(() => {
    const map = {};
    (status?.other || []).forEach((o) => {
      map[o.product_id] = o;
    });
    return map;
  }, [status]);

  const loanByProduct = useMemo(() => {
    const map = {};
    (status?.loans || []).forEach((l) => {
      const current = map[l.product_id] || { outstanding: 0, last: null };
      current.outstanding = round2(current.outstanding + l.outstanding);
      if (
        l.last_payment_date &&
        (!current.last || l.last_payment_date > current.last.date)
      ) {
        current.last = {
          date: l.last_payment_date,
          amount: l.last_payment_amount,
        };
      }
      map[l.product_id] = current;
    });
    return map;
  }, [status]);

  // What is still owed for the chosen period, by product
  const expected = useMemo(() => {
    const map = {};
    if (!schedule?.row) return map;
    schedule.columns.forEach((c) => {
      const item = schedule.row.items[c.key];
      if (!item) return;
      const remaining = round2(item.expected - item.paid);
      if (remaining <= 0) return;
      const productId = Number(c.key.split("_")[1]);
      map[productId] = round2((map[productId] || 0) + remaining);
    });
    return map;
  }, [schedule]);

  const canEnter = (p) =>
    !!p.linked_account_id && (p.category !== "loan" || !!loanByProduct[p.id]);

  const hintFor = (p) => {
    if (p.category === "loan") {
      const l = loanByProduct[p.id];
      if (!l) return "No active loan of this type";
      return `Owes ${money(l.outstanding)}${l.last ? ` · last repaid ${fmtDate(l.last.date)} (${money(l.last.amount)})` : " · no repayment yet"}`;
    }
    const s = savingsInfo[p.id];
    if (s) {
      return `Balance ${money(s.balance)}${s.last_date ? ` · last paid ${fmtDate(s.last_date)} (${money(s.last_amount)})` : " · no payment yet"}`;
    }
    const o = otherInfo[p.id];
    if (o) return `Last paid ${fmtDate(o.last_date)} (${money(o.last_amount)})`;
    return "No payments yet";
  };

  const fillOne = (productId) =>
    setAmounts((cur) => ({ ...cur, [productId]: String(expected[productId]) }));
  const fillAll = () => {
    const next = {};
    entryProducts.forEach((p) => {
      if (expected[p.id] && canEnter(p)) next[p.id] = String(expected[p.id]);
    });
    setAmounts(next);
  };
  const hasExpected = entryProducts.some((p) => expected[p.id] && canEnter(p));

  const total = round2(
    entryProducts.reduce(
      (sum, p) => sum + (canEnter(p) ? num(amounts[p.id]) : 0),
      0,
    ),
  );

  const save = async (e) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      alert("Choose a valid date");
      return;
    }

    const toSave = {};
    entryProducts.forEach((p) => {
      const v = num(amounts[p.id]);
      if (v > 0 && canEnter(p)) toSave[p.id] = v;
    });
    if (Object.keys(toSave).length === 0) {
      alert("Enter at least one amount first");
      return;
    }
    if (
      !window.confirm(
        `Record ${money(total)} for ${status.member.full_name}, dated ${fmtDate(date)}?`,
      )
    )
      return;

    setSaving(true);
    setMessage(null);
    try {
      const res = await recordBulkPayments({
        date,
        notes,
        entries: [{ member_id: status.member.id, amounts: toSave }],
      });
      const saved = (res.data.saved_member_ids || []).includes(
        status.member.id,
      );
      const skipped = res.data.skipped || [];
      if (saved) setAmounts({});
      setMessage({ text: res.data.message, ok: skipped.length === 0, skipped });
      await Promise.all([loadStatus(memberId), loadSchedule(memberId)]);
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Failed to record the payment",
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const groups = [];
  entryProducts.forEach((p) => {
    const last = groups[groups.length - 1];
    if (last && last.category === p.category) last.items.push(p);
    else groups.push({ category: p.category, items: [p] });
  });

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Record Payment: One Member</h2>

      <Card>
        <label className="text-xs text-gray-500 block mb-1">
          Member (type a name or number)
        </label>
        <div className="max-w-md">
          <MemberSearchSelect
            value={memberId}
            onChange={(id) => setMemberId(id ? Number(id) : "")}
          />
        </div>
      </Card>

      {!memberId && (
        <p className="text-gray-500">
          Choose a member to see where they stand.
        </p>
      )}
      {memberId && statusLoading && !status && (
        <p className="text-gray-500">Loading...</p>
      )}

      {status && (
        <>
          {status.member.status !== "active" && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-4 py-2">
              This member is not active.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <p className="text-sm text-gray-500 font-medium">Total savings</p>
              <p className="text-2xl font-bold text-green-600 mt-1">
                {money(status.savings_total)}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-gray-500 font-medium">Owes on loans</p>
              <p className="text-2xl font-bold text-red-600 mt-1">
                {money(status.loans_total)}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-gray-500 font-medium">Last payment</p>
              {status.last_payment ? (
                <>
                  <p className="text-xl font-bold mt-1">
                    {fmtDate(status.last_payment.date)}
                  </p>
                  <p className="text-xs text-gray-500">
                    {daysAgo(status.last_payment.date)} ·{" "}
                    {money(status.last_payment.total)}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {status.last_payment.items
                      .map((i) => `${i.product} ${money(i.amount)}`)
                      .join(", ")}
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-500 mt-1">
                  No payment on record
                </p>
              )}
            </Card>
          </div>

          <Card>
            <h3 className="font-semibold mb-2">
              Where {status.member.full_name} stands
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-gray-500 text-xs uppercase border-b border-gray-200">
                    <th className="py-2 pr-3">Account</th>
                    <th className="py-2 px-3 text-right">Balance / owed</th>
                    <th className="py-2 pl-3">Last payment</th>
                  </tr>
                </thead>
                <tbody>
                  {status.savings.map((s) => (
                    <tr
                      key={`s${s.product_id}`}
                      className="border-b border-gray-50"
                    >
                      <td className="py-2 pr-3">{s.name}</td>
                      <td className="py-2 px-3 text-right font-medium text-green-700 whitespace-nowrap">
                        {money(s.balance)}
                      </td>
                      <td className="py-2 pl-3 text-gray-600">
                        {s.last_date
                          ? `${fmtDate(s.last_date)} · ${money(s.last_amount)} (${daysAgo(s.last_date)})`
                          : "None yet"}
                      </td>
                    </tr>
                  ))}
                  {status.loans.map((l) => (
                    <tr key={`l${l.id}`} className="border-b border-gray-50">
                      <td className="py-2 pr-3">
                        {l.product_name} (loan from {fmtDate(l.date_issued)})
                      </td>
                      <td className="py-2 px-3 text-right font-medium text-red-600 whitespace-nowrap">
                        {money(l.outstanding)}
                      </td>
                      <td className="py-2 pl-3 text-gray-600">
                        {l.last_payment_date
                          ? `${fmtDate(l.last_payment_date)} · ${money(l.last_payment_amount)} (${daysAgo(l.last_payment_date)})`
                          : "No repayment yet"}
                      </td>
                    </tr>
                  ))}
                  {status.other.map((o) => (
                    <tr
                      key={`o${o.product_id}`}
                      className="border-b border-gray-50"
                    >
                      <td className="py-2 pr-3">{o.name}</td>
                      <td className="py-2 px-3 text-right text-gray-300">—</td>
                      <td className="py-2 pl-3 text-gray-600">
                        {fmtDate(o.last_date)} · {money(o.last_amount)} (
                        {daysAgo(o.last_date)})
                      </td>
                    </tr>
                  ))}
                  {status.savings.length === 0 &&
                    status.loans.length === 0 &&
                    status.other.length === 0 && (
                      <tr>
                        <td colSpan="3" className="py-3 text-gray-500">
                          Nothing recorded for this member yet.
                        </td>
                      </tr>
                    )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
              <div>
                <h3 className="font-semibold">Expected</h3>
                <p className="text-xs text-gray-500">
                  {schedule
                    ? `${fmtDate(schedule.start)} to ${fmtDate(schedule.end)}`
                    : "Loading the schedule..."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className={inputClass}
                >
                  <option value="month">Monthly</option>
                  <option value="week">Weekly</option>
                </select>
                <Button
                  variant="secondary"
                  onClick={fillAll}
                  disabled={!hasExpected}
                >
                  Fill expected
                </Button>
              </div>
            </div>

            {schedule && !schedule.row && (
              <p className="text-sm text-gray-500">
                Nothing is scheduled for this member in this period.
              </p>
            )}
            {schedule?.row && (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-gray-500 text-xs uppercase border-b border-gray-200">
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 px-3 text-right">Due</th>
                    <th className="py-2 px-3 text-right">Paid</th>
                    <th className="py-2 pl-3 text-right">Still to pay</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.columns
                    .filter((c) => schedule.row.items[c.key])
                    .map((c) => {
                      const item = schedule.row.items[c.key];
                      const remaining = Math.max(
                        round2(item.expected - item.paid),
                        0,
                      );
                      return (
                        <tr key={c.key} className="border-b border-gray-50">
                          <td className="py-2 pr-3">{c.label}</td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {money(item.expected)}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap text-green-700">
                            {money(item.paid)}
                          </td>
                          <td
                            className={`py-2 pl-3 text-right whitespace-nowrap font-medium ${remaining > 0 ? "text-red-600" : "text-gray-400"}`}
                          >
                            {remaining > 0 ? money(remaining) : "Paid"}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}
          </Card>

          <form onSubmit={save} className="space-y-4">
            <Card>
              <div className="flex flex-wrap items-end gap-3 mb-4">
                <div>
                  <label className="text-xs text-gray-500 block">
                    Payment date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="flex-1 min-w-[180px]">
                  <label className="text-xs text-gray-500 block">
                    Note (optional)
                  </label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={`${inputClass} w-full`}
                  />
                </div>
              </div>

              {groups.map((g) => (
                <div key={g.category} className="mb-3">
                  <p className="text-xs font-semibold uppercase text-gray-400 mb-1">
                    {GROUP_LABEL[g.category]}
                  </p>
                  <div className="divide-y divide-gray-100">
                    {g.items.map((p) => {
                      const enabled = canEnter(p);
                      return (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-2"
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${enabled ? "" : "text-gray-400"}`}
                            >
                              {p.name}
                              {!p.linked_account_id && (
                                <span
                                  className="ml-1 text-red-500"
                                  title="Not linked to a ledger account. Link it on the Products page first."
                                >
                                  ⚠
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-gray-500">
                              {hintFor(p)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            {expected[p.id] && enabled && (
                              <button
                                type="button"
                                onClick={() => fillOne(p.id)}
                                className="text-xs text-primary-600 hover:underline whitespace-nowrap"
                              >
                                Use {money(expected[p.id])}
                              </button>
                            )}
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={!enabled}
                              value={amounts[p.id] ?? ""}
                              onChange={(e) =>
                                setAmounts({
                                  ...amounts,
                                  [p.id]: e.target.value,
                                })
                              }
                              onWheel={(e) => e.target.blur()}
                              className="w-32 border border-gray-300 rounded px-2 py-1 text-right text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-200">
                <p className="font-semibold">Total: {money(total)}</p>
                <Button type="submit" disabled={saving || total <= 0}>
                  {saving ? "Recording..." : `Record ${money(total)}`}
                </Button>
              </div>
            </Card>
          </form>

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

          {status.recent.length > 0 && (
            <Card>
              <h3 className="font-semibold mb-2">Recent activity</h3>
              <ul className="divide-y divide-gray-100 text-sm">
                {status.recent.map((r, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1.5">
                    <span className="text-gray-600">
                      {fmtDate(r.date)} · {KIND_LABEL[r.kind]}: {r.product}
                    </span>
                    <span
                      className={`font-medium whitespace-nowrap ${r.kind === "withdrawal" ? "text-red-600" : "text-green-700"}`}
                    >
                      {r.kind === "withdrawal" ? "−" : ""}
                      {money(r.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default MemberPaymentPage;
