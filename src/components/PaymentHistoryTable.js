import React, { useState, useEffect, useCallback } from "react";
import toLocalDateString from "../utils/dateHelper";

function getWeekRange(date) {
  const d = new Date(date);
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((day + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return [toLocalDateString(monday), toLocalDateString(sunday)];
}

function getMonthRange(date) {
  const d = new Date(date);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return [toLocalDateString(first), toLocalDateString(last)];
}

function getYearRange(date) {
  const d = new Date(`${date}T00:00:00`);
  return [
    toLocalDateString(new Date(d.getFullYear(), 0, 1)),
    toLocalDateString(new Date(d.getFullYear(), 11, 31)),
  ];
}

const rangeFor = (type, date) =>
  type === "week"
    ? getWeekRange(date)
    : type === "year"
      ? getYearRange(date)
      : getMonthRange(date);

const fmt = (s) => new Date(`${s}T00:00:00`).toLocaleDateString();

function PaymentHistoryTable({ fetchFn }) {
  const [filterType, setFilterType] = useState("month");
  const [yearGroup, setYearGroup] = useState("month");
  const [anchorDate, setAnchorDate] = useState(toLocalDateString(new Date()));
  const [rows, setRows] = useState([]);
  const [columns, setColumns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const byMonth = filterType === "year" && yearGroup === "month";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [from, to] = rangeFor(filterType, anchorDate);
      const res = await fetchFn(from, to);
      const data = res.data;

      const grouped = {};
      const colSet = new Set();
      data.forEach((r) => {
        const colLabel = r.product_name || r.type;
        colSet.add(colLabel);

        const d = new Date(r.date);
        const key = byMonth
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
          : r.date;
        if (!grouped[key]) {
          grouped[key] = {
            key,
            label: byMonth
              ? d.toLocaleDateString(undefined, {
                  month: "short",
                  year: "numeric",
                })
              : d.toLocaleDateString(),
          };
        }
        grouped[key][colLabel] =
          (grouped[key][colLabel] || 0) + parseFloat(r.amount);
      });

      setRows(
        Object.values(grouped).sort((a, b) => a.key.localeCompare(b.key)),
      );
      setColumns([...colSet]);
    } catch {
      setRows([]);
      setColumns([]);
      setError("Couldn't load the payment history. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [filterType, anchorDate, byMonth, fetchFn]);

  useEffect(() => {
    load();
  }, [load]);

  // Move to the previous or next week, month or year
  const shift = (direction) => {
    const d = new Date(`${anchorDate}T00:00:00`);
    if (filterType === "week") d.setDate(d.getDate() + 7 * direction);
    else if (filterType === "month") d.setMonth(d.getMonth() + direction, 1);
    else d.setFullYear(d.getFullYear() + direction, 0, 1);
    setAnchorDate(toLocalDateString(d));
  };

  const [periodFrom, periodTo] = rangeFor(filterType, anchorDate);

  const columnTotal = (col) => rows.reduce((sum, r) => sum + (r[col] || 0), 0);
  const rowTotal = (row) =>
    columns.reduce((sum, col) => sum + (row[col] || 0), 0);
  const grandTotal = columns.reduce((sum, col) => sum + columnTotal(col), 0);

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 mb-2">
        <div>
          <label className="text-xs text-gray-500 block mb-1">View by</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="border border-gray-300 rounded-md px-3 py-2"
          >
            <option value="week">Week</option>
            <option value="month">Month</option>
            <option value="year">Year</option>
          </select>
        </div>
        {filterType === "year" && (
          <div>
            <label className="text-xs text-gray-500 block mb-1">Show</label>
            <select
              value={yearGroup}
              onChange={(e) => setYearGroup(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-2"
            >
              <option value="month">By month</option>
              <option value="date">By date</option>
            </select>
          </div>
        )}
        <div>
          <label className="text-xs text-gray-500 block mb-1">
            Any date in that {filterType}
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shift(-1)}
              className="border border-gray-300 rounded-md px-3 py-2 hover:bg-gray-50"
              aria-label="Previous"
            >
              ‹
            </button>
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-2"
            />
            <button
              type="button"
              onClick={() => shift(1)}
              className="border border-gray-300 rounded-md px-3 py-2 hover:bg-gray-50"
              aria-label="Next"
            >
              ›
            </button>
          </div>
        </div>
      </div>
      <p className="text-xs text-gray-500 mb-4">
        Showing {fmt(periodFrom)} to {fmt(periodTo)}
      </p>

      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : rows.length === 0 ? (
        <p className="text-gray-500">No payments recorded in this period.</p>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[600px]">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide border-b border-gray-200">
                <th className="py-3 px-4 sticky left-0 bg-gray-50">
                  {byMonth ? "Month" : "Date"}
                </th>
                {columns.map((col) => (
                  <th key={col} className="py-3 px-4 whitespace-nowrap">
                    {col}
                  </th>
                ))}
                <th className="py-3 px-4 font-bold">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-gray-50 hover:bg-gray-50"
                >
                  <td className="py-2 px-4 whitespace-nowrap sticky left-0 bg-white">
                    {row.label}
                  </td>
                  {columns.map((col) => (
                    <td key={col} className="py-2 px-4">
                      {row[col] ? `₦${row[col].toLocaleString()}` : "-"}
                    </td>
                  ))}
                  <td className="py-2 px-4 font-bold">
                    ₦{rowTotal(row).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                <td className="py-3 px-4 sticky left-0 bg-gray-100">PAYMENT</td>
                {columns.map((col) => (
                  <td key={col} className="py-3 px-4">
                    ₦{columnTotal(col).toLocaleString()}
                  </td>
                ))}
                <td className="py-3 px-4">₦{grandTotal.toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

export default PaymentHistoryTable;
