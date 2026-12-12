import React, { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import { getProducts, getComparePayments } from "../api/api";
import { toLocalDateString } from "../utils/dateHelper";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";

const selectClass =
  "w-full border border-gray-300 rounded-md px-3 py-2 text-sm";
const money = (n) =>
  Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const round2 = (n) => Math.round(n * 100) / 100;
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const alnum = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const toAmount = (v) => {
  if (typeof v === "number") return v;
  const n = parseFloat(String(v ?? "").replace(/[₦,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
// Same reading as the Excel import page, so dates match the way they were imported
const parseDate = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : toLocalDateString(d);
};
const fmtDate = (s) =>
  s ? new Date(`${s}T00:00:00`).toLocaleDateString() : "no date";

const TOTAL_ROW = /^(grand\s*|sub\s*)?total/i;
const SKIP_HEADER = /^(s\/?n|sn|no\.?|total|balance|sum)$/i;
const STATUS_TEXT = {
  excel_only: "In Excel, nothing on the platform",
  platform_only: "On the platform, nothing in Excel",
  differs: "Amounts differ",
  same: "Matches",
};
const STATUS_STYLE = {
  excel_only: "bg-amber-100 text-amber-700",
  platform_only: "bg-blue-100 text-blue-700",
  differs: "bg-red-100 text-red-700",
  same: "bg-green-100 text-green-700",
};

// The same way the import page finds the heading row, with an optional manual choice
const readSheet = (wb, sheetName, headerOverride) => {
  const sheet = wb.Sheets[sheetName];
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  let headerIndex = headerOverride ? Number(headerOverride) - 1 : -1;
  if (headerIndex < 0) {
    headerIndex = grid.findIndex(
      (row) =>
        row.filter((c) => String(c).trim() !== "").length >= 3 &&
        row.some((c) => /name/i.test(String(c))),
    );
    if (headerIndex === -1)
      headerIndex = grid.findIndex(
        (row) => row.filter((c) => String(c).trim() !== "").length >= 3,
      );
    if (headerIndex === -1) headerIndex = 0;
  }
  // blankrows keeps the real Excel row numbers
  const rows = XLSX.utils.sheet_to_json(sheet, {
    defval: "",
    range: headerIndex,
    blankrows: true,
  });
  return { headerIndex, rows };
};

const guessColumns = (cols) => ({
  name: cols.find((c) => /name/i.test(c)) || "",
  number:
    cols.find((c) =>
      /(member|ledger|passbook).*(no|number)|^\s*(no|number)\.?\s*$/i.test(c),
    ) || "",
  date: cols.find((c) => /date/i.test(c)) || "",
});

const suggestProduct = (header, products) => {
  const h = alnum(header);
  if (!h) return "";
  const exact = products.find((p) => alnum(p.name) === h);
  if (exact) return String(exact.id);
  const partial = products.find((p) => {
    const n = alnum(p.name);
    return h.length >= 4 && n.length >= 4 && (n.includes(h) || h.includes(n));
  });
  return partial ? String(partial.id) : "";
};

// Matches each Excel payment with a platform payment of the same amount (and date, if the sheet has dates)
const pairUp = (row, useDate) => {
  const platformLeft = row.platformItems.map((p) => ({ ...p, used: false }));
  const excelLeft = [];
  row.excelItems.forEach((e) => {
    const index = platformLeft.findIndex(
      (p) =>
        !p.used &&
        Math.abs(p.amount - e.amount) < 0.005 &&
        (!useDate || !e.date || p.date === e.date),
    );
    if (index >= 0) platformLeft[index].used = true;
    else excelLeft.push(e);
  });

  const dateDiffs = [];
  const excelOnly = [];
  excelLeft.forEach((e) => {
    const index = platformLeft.findIndex(
      (p) => !p.used && Math.abs(p.amount - e.amount) < 0.005,
    );
    if (index >= 0) {
      platformLeft[index].used = true;
      dateDiffs.push({ excel: e, platform: platformLeft[index] });
    } else {
      excelOnly.push(e);
    }
  });
  return {
    excelOnly,
    platformOnly: platformLeft.filter((p) => !p.used),
    dateDiffs,
  };
};

function CompareExcelPage() {
  const [products, setProducts] = useState([]);
  const wbRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [sheetNames, setSheetNames] = useState([]);
  const [sheetName, setSheetName] = useState("");
  const [headerRow, setHeaderRow] = useState("");
  const [headerIndex, setHeaderIndex] = useState(0);
  const [rows, setRows] = useState([]);
  const [columns, setColumns] = useState([]);
  const [nameCol, setNameCol] = useState("");
  const [numberCol, setNumberCol] = useState("");
  const [dateCol, setDateCol] = useState("");
  const [colMap, setColMap] = useState({});
  const [mode, setMode] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState("diff");
  const [limit, setLimit] = useState(200);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    getProducts()
      .then((res) => setProducts(res.data))
      .catch(() => setError("Couldn't load the products."));
  }, []);

  const productLabel = (p) =>
    `${p.name}${p.category === "loan" ? " (loan repayment)" : ""}`;
  const productName = (id) => {
    const p = products.find((x) => x.id === Number(id));
    return p ? productLabel(p) : `Product ${id}`;
  };

  const dateRangeOf = (rowsIn, column) => {
    const dates = rowsIn
      .map((r) => parseDate(r[column]))
      .filter(Boolean)
      .sort();
    return dates.length ? [dates[0], dates[dates.length - 1]] : null;
  };

  const applyDateColumn = (rowsIn, column) => {
    setDateCol(column);
    const range = column ? dateRangeOf(rowsIn, column) : null;
    if (range) {
      setMode("range");
      setFrom(range[0]);
      setTo(range[1]);
    } else {
      setMode("all");
    }
  };

  const loadSheet = (name, override) => {
    const { headerIndex: hi, rows: r } = readSheet(
      wbRef.current,
      name,
      override,
    );
    setHeaderIndex(hi);
    setRows(r);
    setResult(null);
    setError("");
    const cols = r.length ? Object.keys(r[0]) : [];
    setColumns(cols);
    const g = guessColumns(cols);
    setNameCol(g.name);
    setNumberCol(g.number);
    const map = {};
    cols.forEach((c) => {
      if (
        c === g.name ||
        c === g.number ||
        c === g.date ||
        SKIP_HEADER.test(c.trim())
      )
        return;
      const suggestion = suggestProduct(c, products);
      if (suggestion) map[c] = suggestion;
    });
    setColMap(map);
    applyDateColumn(r, g.date);
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileName(file.name);
    setError("");
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, {
          type: "array",
          cellDates: true,
        });
        wbRef.current = wb;
        setSheetNames(wb.SheetNames);
        setSheetName(wb.SheetNames[0]);
        setHeaderRow("");
        loadSheet(wb.SheetNames[0], "");
      } catch {
        setError("That file couldn't be read as an Excel workbook.");
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const buildComparison = (data) => {
    const memberById = new Map(data.members.map((m) => [m.id, m]));
    const byNumber = new Map();
    const byName = new Map();
    data.members.forEach((m) => {
      if (m.member_number) byNumber.set(norm(m.member_number), m);
      const key = norm(m.full_name);
      byName.set(key, byName.has(key) ? null : m); // null: two members share this name
    });

    const findMember = (r) => {
      const number = numberCol ? norm(r[numberCol]) : "";
      if (number && byNumber.has(number))
        return { member: byNumber.get(number) };
      const name = nameCol ? norm(r[nameCol]) : "";
      if (name && byName.has(name)) {
        const m = byName.get(name);
        return m ? { member: m } : { ambiguous: true };
      }
      return {};
    };

    const mapped = Object.entries(colMap).filter(([, id]) => id);
    const mappedProducts = new Set(mapped.map(([, id]) => Number(id)));

    const excel = new Map();
    const unmatched = new Map();
    let ignoredTotals = 0;
    let noDate = 0;
    let outOfRange = 0;

    rows.forEach((r, i) => {
      const label = String(
        (nameCol && r[nameCol]) || (numberCol && r[numberCol]) || "",
      ).trim();
      if (!label) return;
      if (TOTAL_ROW.test(label)) {
        ignoredTotals++;
        return;
      }

      const date = dateCol ? parseDate(r[dateCol]) : null;
      if (mode === "range") {
        if (!date) {
          noDate++;
          return;
        }
        if (date < from || date > to) {
          outOfRange++;
          return;
        }
      }

      const found = findMember(r);
      const rowNo = headerIndex + 2 + i;
      mapped.forEach(([col, productId]) => {
        const amount = toAmount(r[col]);
        if (amount <= 0) return;
        if (!found.member) {
          const u = unmatched.get(label) || {
            label,
            rows: 0,
            total: 0,
            ambiguous: !!found.ambiguous,
          };
          u.rows += 1;
          u.total = round2(u.total + amount);
          unmatched.set(label, u);
          return;
        }
        const key = `${found.member.id}:${productId}`;
        const cur = excel.get(key) || {
          member: found.member,
          productId: Number(productId),
          total: 0,
          items: [],
        };
        cur.total = round2(cur.total + amount);
        cur.items.push({ row: rowNo, date, amount });
        excel.set(key, cur);
      });
    });

    const platform = new Map();
    data.entries.forEach(([id, memberId, productId, amount, date, kind]) => {
      if (!mappedProducts.has(productId)) return; // only the accounts you chose to compare
      const member = memberById.get(memberId);
      if (!member) return;
      const key = `${memberId}:${productId}`;
      const cur = platform.get(key) || {
        member,
        productId,
        total: 0,
        items: [],
      };
      cur.total = round2(cur.total + amount);
      cur.items.push({ id, date, amount, kind });
      platform.set(key, cur);
    });

    const list = [];
    new Set([...excel.keys(), ...platform.keys()]).forEach((key) => {
      const e = excel.get(key);
      const p = platform.get(key);
      const base = e || p;
      const ex = e ? e.total : 0;
      const pl = p ? p.total : 0;
      const diff = round2(ex - pl);
      const status =
        Math.abs(diff) < 0.005
          ? "same"
          : pl === 0
            ? "excel_only"
            : ex === 0
              ? "platform_only"
              : "differs";
      list.push({
        key,
        member: base.member,
        productId: base.productId,
        excel: ex,
        platform: pl,
        diff,
        status,
        excelItems: e ? e.items : [],
        platformItems: p ? p.items : [],
      });
    });
    list.sort(
      (a, b) =>
        Math.abs(b.diff) - Math.abs(a.diff) ||
        a.member.full_name.localeCompare(b.member.full_name),
    );

    return {
      list,
      unmatched: [...unmatched.values()].sort((a, b) => b.total - a.total),
      ignoredTotals,
      noDate,
      outOfRange,
      excelTotal: round2(list.reduce((s, r) => s + r.excel, 0)),
      platformTotal: round2(list.reduce((s, r) => s + r.platform, 0)),
      useDate: !!dateCol,
    };
  };

  const runCompare = async () => {
    if (!nameCol && !numberCol) {
      setError("Choose the column that holds the member's name or number.");
      return;
    }
    if (!Object.values(colMap).some(Boolean)) {
      setError("Choose at least one amount column to compare.");
      return;
    }
    if (mode === "range" && (!dateCol || !from || !to)) {
      setError("Choose the date column and both dates, or compare all dates.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await getComparePayments(
        mode === "range" ? from : "",
        mode === "range" ? to : "",
      );
      setResult(buildComparison(res.data));
      setOpen(null);
      setLimit(200);
      setFilter("diff");
    } catch (err) {
      setError(
        err.response?.data?.error || "Couldn't load the platform's payments.",
      );
    } finally {
      setLoading(false);
    }
  };

  const download = () => {
    const diffRows = result.list.filter((r) => r.status !== "same");
    const who = (r) => [r.member.member_number || "", r.member.full_name];

    const differences = [
      [
        "Member no.",
        "Member",
        "Account",
        "In Excel",
        "On platform",
        "Difference (Excel minus platform)",
        "What it means",
      ],
      ...diffRows.map((r) => [
        ...who(r),
        productName(r.productId),
        r.excel,
        r.platform,
        r.diff,
        STATUS_TEXT[r.status],
      ]),
    ];

    const entries = [
      [
        "Member no.",
        "Member",
        "Account",
        "Where",
        "Excel row",
        "Date",
        "Amount",
        "What to do",
      ],
    ];
    diffRows.forEach((r) => {
      const p = pairUp(r, result.useDate);
      p.excelOnly.forEach((e) =>
        entries.push([
          ...who(r),
          productName(r.productId),
          "In Excel only",
          e.row,
          e.date || "",
          e.amount,
          "Add it on the platform",
        ]),
      );
      p.platformOnly.forEach((x) =>
        entries.push([
          ...who(r),
          productName(r.productId),
          "On the platform only",
          "",
          x.date,
          x.amount,
          "Check it. Delete it if it was a mistake",
        ]),
      );
      p.dateDiffs.forEach((d) =>
        entries.push([
          ...who(r),
          productName(r.productId),
          "Same amount, different date",
          d.excel.row,
          `Excel ${d.excel.date || "none"}, platform ${d.platform.date}`,
          d.excel.amount,
          "Check which date is right",
        ]),
      );
    });

    const names = [
      ["Name or number in Excel", "Rows", "Total", "Note"],
      ...result.unmatched.map((u) => [
        u.label,
        u.rows,
        u.total,
        u.ambiguous
          ? "Two members share this name"
          : "Not found on the platform",
      ]),
    ];

    const wb = XLSX.utils.book_new();
    [
      ["Differences", differences],
      ["Entries to check", entries],
      ["Unmatched names", names],
    ].forEach(([title, data]) => {
      const sheet = XLSX.utils.aoa_to_sheet(data);
      sheet["!cols"] = data[0].map((_, i) => ({ wch: i === 1 ? 30 : 18 }));
      XLSX.utils.book_append_sheet(wb, sheet, title);
    });
    XLSX.writeFile(wb, "excel-comparison.xlsx");
  };

  const sortedProducts = [...products].sort(
    (a, b) =>
      a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  );
  const amountColumns = columns.filter(
    (c) => c !== nameCol && c !== numberCol && c !== dateCol,
  );

  const shown = result
    ? result.list.filter((r) => filter === "all" || r.status !== "same")
    : [];
  const differing = result
    ? result.list.filter((r) => r.status !== "same")
    : [];
  const membersDiffering = new Set(differing.map((r) => r.member.id)).size;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">Compare with Excel</h2>
        <p className="text-sm text-gray-500">
          Checks your Excel payments against the Payments Ledger. It only reads.
          Nothing on the platform is changed.
        </p>
      </div>

      <Card>
        <h3 className="font-semibold mb-3">1. Choose your Excel file</h3>
        <div className="flex flex-wrap items-end gap-4">
          <label className="inline-block text-sm font-medium border border-gray-300 rounded-md px-3 py-2 cursor-pointer hover:bg-gray-50">
            {fileName ? "Choose another file" : "Choose file"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFile}
              className="hidden"
            />
          </label>
          {fileName && (
            <span className="text-sm text-gray-600 pb-2">{fileName}</span>
          )}
          {sheetNames.length > 1 && (
            <div>
              <label className="text-xs text-gray-500 block">Sheet</label>
              <select
                value={sheetName}
                onChange={(e) => {
                  setSheetName(e.target.value);
                  setHeaderRow("");
                  loadSheet(e.target.value, "");
                }}
                className={selectClass}
              >
                {sheetNames.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
          {rows.length > 0 && (
            <div>
              <label className="text-xs text-gray-500 block">
                Heading row (found: {headerIndex + 1})
              </label>
              <input
                type="number"
                min="1"
                value={headerRow}
                placeholder="auto"
                onChange={(e) => setHeaderRow(e.target.value)}
                onBlur={() => loadSheet(sheetName, headerRow)}
                className={`${selectClass} w-28`}
              />
            </div>
          )}
        </div>
        {rows.length > 0 && (
          <p className="text-xs text-gray-500 mt-2">
            {rows.length} rows read below the heading row.
          </p>
        )}
      </Card>

      {rows.length > 0 && (
        <>
          <Card>
            <h3 className="font-semibold mb-3">
              2. Tell it which columns are which
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="text-xs text-gray-500 block">
                  Member name
                </label>
                <select
                  value={nameCol}
                  onChange={(e) => setNameCol(e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500 block">
                  Member number (optional, matched first)
                </label>
                <select
                  value={numberCol}
                  onChange={(e) => setNumberCol(e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500 block">
                  Payment date (optional)
                </label>
                <select
                  value={dateCol}
                  onChange={(e) => applyDateColumn(rows, e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="text-sm font-medium mb-1">Amount columns</p>
            <p className="text-xs text-gray-500 mb-2">
              For each column of amounts, choose the account it belongs to.
              Leave the others as "Don't compare".
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 max-h-72 overflow-y-auto">
              {amountColumns.map((c) => (
                <div key={c} className="flex items-center gap-3">
                  <span className="w-1/2 text-sm truncate" title={c}>
                    {c}
                  </span>
                  <select
                    value={colMap[c] || ""}
                    onChange={(e) =>
                      setColMap({ ...colMap, [c]: e.target.value })
                    }
                    className={`${selectClass} w-1/2`}
                  >
                    <option value="">Don't compare</option>
                    {sortedProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {productLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 className="font-semibold mb-3">3. Which dates?</h3>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  checked={mode === "all"}
                  onChange={() => setMode("all")}
                />
                All dates: compare each member's total, however old
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  checked={mode === "range"}
                  onChange={() => setMode("range")}
                  disabled={!dateCol}
                />
                Only payments dated between
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  disabled={mode !== "range"}
                  className="border border-gray-300 rounded-md px-2 py-1 text-sm"
                />
                and
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  disabled={mode !== "range"}
                  className="border border-gray-300 rounded-md px-2 py-1 text-sm"
                />
              </label>
              {!dateCol && (
                <p className="text-xs text-gray-500">
                  Your sheet has no date column chosen, so all dates are
                  compared. If you imported without a date column, the platform
                  recorded the import day as the date, so comparing all dates is
                  the right choice.
                </p>
              )}
            </div>
            <div className="mt-4">
              <Button onClick={runCompare} disabled={loading}>
                {loading ? "Comparing..." : "Compare"}
              </Button>
            </div>
          </Card>
        </>
      )}

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2">
          {error}
        </p>
      )}

      {result && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <p className="text-sm text-gray-500 font-medium">
                Members with differences
              </p>
              <p
                className={`text-2xl font-bold mt-1 ${membersDiffering ? "text-red-600" : "text-green-600"}`}
              >
                {membersDiffering}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-gray-500 font-medium">In Excel</p>
              <p className="text-xl font-bold mt-1">
                ₦{money(result.excelTotal)}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-gray-500 font-medium">
                On the platform
              </p>
              <p className="text-xl font-bold mt-1">
                ₦{money(result.platformTotal)}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-gray-500 font-medium">Difference</p>
              <p
                className={`text-xl font-bold mt-1 ${Math.abs(result.excelTotal - result.platformTotal) < 0.005 ? "text-green-600" : "text-red-600"}`}
              >
                ₦{money(round2(result.excelTotal - result.platformTotal))}
              </p>
            </Card>
          </div>

          {(result.ignoredTotals > 0 ||
            result.noDate > 0 ||
            result.outOfRange > 0) && (
            <p className="text-xs text-gray-500">
              {result.ignoredTotals > 0 &&
                `${result.ignoredTotals} total row(s) skipped. `}
              {result.noDate > 0 &&
                `${result.noDate} row(s) skipped because their date couldn't be read. `}
              {result.outOfRange > 0 &&
                `${result.outOfRange} row(s) skipped because they fall outside the dates.`}
            </p>
          )}

          {result.unmatched.length > 0 && (
            <Card>
              <h3 className="font-semibold mb-1 text-amber-700">
                {result.unmatched.length} name(s) in Excel couldn't be matched
                to a member
              </h3>
              <p className="text-xs text-gray-500 mb-2">
                Their amounts are not in the comparison below. Fix the spelling
                or number in Excel (or the member on the platform) and compare
                again.
              </p>
              <ul className="divide-y divide-gray-100 text-sm max-h-48 overflow-y-auto">
                {result.unmatched.map((u) => (
                  <li
                    key={u.label}
                    className="flex justify-between gap-3 py-1.5"
                  >
                    <span>
                      {u.label}
                      {u.ambiguous && (
                        <span className="ml-2 text-xs text-amber-700">
                          two members share this name
                        </span>
                      )}
                    </span>
                    <span className="text-gray-600 whitespace-nowrap">
                      {u.rows} row(s) · ₦{money(u.total)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setLimit(200);
                }}
                className="border border-gray-300 rounded-md px-3 py-2 text-sm"
              >
                <option value="diff">
                  Differences only ({differing.length})
                </option>
                <option value="all">Everything ({result.list.length})</option>
              </select>
            </div>
            <Button
              variant="secondary"
              onClick={download}
              disabled={differing.length === 0 && result.unmatched.length === 0}
            >
              Download Excel
            </Button>
          </div>

          {shown.length === 0 ? (
            <p className="text-green-700 bg-green-50 border border-green-200 rounded-md px-4 py-3 text-sm">
              Every compared amount matches the platform.
            </p>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-gray-500 text-xs uppercase border-b border-gray-200 bg-gray-50">
                    <th className="py-2 px-3">Member</th>
                    <th className="py-2 px-3">Account</th>
                    <th className="py-2 px-3 text-right">Excel</th>
                    <th className="py-2 px-3 text-right">Platform</th>
                    <th className="py-2 px-3 text-right">Difference</th>
                    <th className="py-2 px-3">What it means</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, limit).map((r) => {
                    const isOpen = open === r.key;
                    const detail = isOpen ? pairUp(r, result.useDate) : null;
                    return (
                      <React.Fragment key={r.key}>
                        <tr
                          onClick={() => setOpen(isOpen ? null : r.key)}
                          className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer"
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-medium">
                              {r.member.full_name}
                            </span>
                            <p className="text-xs text-gray-400">
                              {r.member.member_number
                                ? `No. ${r.member.member_number}`
                                : "No number"}
                            </p>
                          </td>
                          <td className="py-2 px-3">
                            {productName(r.productId)}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {money(r.excel)}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {money(r.platform)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right whitespace-nowrap font-medium ${r.status === "same" ? "text-gray-400" : "text-red-600"}`}
                          >
                            {r.diff > 0 ? "+" : ""}
                            {money(r.diff)}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`text-xs rounded-full px-2 py-0.5 ${STATUS_STYLE[r.status]}`}
                            >
                              {STATUS_TEXT[r.status]}
                            </span>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-gray-50">
                            <td colSpan="6" className="px-4 py-3">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                                <div>
                                  <p className="font-medium mb-1">
                                    In Excel only ({detail.excelOnly.length})
                                  </p>
                                  {detail.excelOnly.length === 0 ? (
                                    <p className="text-gray-400 text-xs">
                                      None
                                    </p>
                                  ) : (
                                    <ul>
                                      {detail.excelOnly.map((e, i) => (
                                        <li key={i} className="text-gray-700">
                                          Row {e.row} · {fmtDate(e.date)} · ₦
                                          {money(e.amount)}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                                <div>
                                  <p className="font-medium mb-1">
                                    On the platform only (
                                    {detail.platformOnly.length})
                                  </p>
                                  {detail.platformOnly.length === 0 ? (
                                    <p className="text-gray-400 text-xs">
                                      None
                                    </p>
                                  ) : (
                                    <ul>
                                      {detail.platformOnly.map((x, i) => (
                                        <li key={i} className="text-gray-700">
                                          {fmtDate(x.date)} · ₦{money(x.amount)}
                                          {x.kind === "r" ? " · repayment" : ""}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                                <div>
                                  <p className="font-medium mb-1">
                                    Same amount, different date (
                                    {detail.dateDiffs.length})
                                  </p>
                                  {detail.dateDiffs.length === 0 ? (
                                    <p className="text-gray-400 text-xs">
                                      None
                                    </p>
                                  ) : (
                                    <ul>
                                      {detail.dateDiffs.map((d, i) => (
                                        <li key={i} className="text-gray-700">
                                          ₦{money(d.excel.amount)} · Excel{" "}
                                          {fmtDate(d.excel.date)} (row{" "}
                                          {d.excel.row}), platform{" "}
                                          {fmtDate(d.platform.date)}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {shown.length > limit && (
            <Button variant="secondary" onClick={() => setLimit(limit + 200)}>
              Show 200 more ({shown.length - limit} left)
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export default CompareExcelPage;
