import React, { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import {
  getPassbooks,
  getPassbookSheets,
  markPassbooks,
  setPassbookBaseline,
} from "../api/api";
import { downloadPassbookPDF } from "../utils/passbookPdf";
import { toLocalDateString } from "../utils/dateHelper";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";

const inputClass = "border border-gray-300 rounded-md px-3 py-2 text-sm";
const fmt = (s) => {
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
};
const lastMonthEnd = () => {
  const d = new Date();
  return toLocalDateString(new Date(d.getFullYear(), d.getMonth(), 0));
};

function PassbookPage() {
  const { user } = useAuth();
  const [scope, setScope] = useState("active");
  const [filter, setFilter] = useState("new");
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState({});
  const [to, setTo] = useState(toLocalDateString(new Date()));
  const [baselineDate, setBaselineDate] = useState(lastMonthEnd());
  const [batch, setBatch] = useState(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  const load = () =>
    getPassbooks(scope)
      .then((res) => setData(res.data))
      .catch(() =>
        setMessage({ text: "Couldn't load the passbooks.", ok: false }),
      );

  useEffect(() => {
    setData(null);
    setSelected({});
    setBatch(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const members = data?.members || [];
  const unsetCount = members.filter((m) => !m.baseline).length;
  const withNew = members.filter((m) => m.baseline && m.new_count > 0).length;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === "new" && !(m.baseline && m.new_count > 0)) return false;
      if (filter === "unset" && m.baseline) return false;
      if (
        q &&
        !`${m.full_name} ${m.member_number || ""}`.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [members, filter, search]);

  const selectable = shown.filter((m) => m.baseline && m.new_count > 0);
  const chosen = members.filter((m) => selected[m.id]);
  const allShownChosen =
    selectable.length > 0 && selectable.every((m) => selected[m.id]);

  const toggle = (id) => setSelected((cur) => ({ ...cur, [id]: !cur[id] }));
  const toggleAll = () => {
    const next = { ...selected };
    selectable.forEach((m) => {
      next[m.id] = !allShownChosen;
    });
    setSelected(next);
  };

  const setStartingPoint = async () => {
    const ok = window.confirm(
      `Tell the system that the passbooks of ${unsetCount} member(s) already show everything up to ${fmt(baselineDate)}?\n\nEntries dated after that will appear on their next sheets.`,
    );
    if (!ok) return;
    setBusy("baseline");
    setMessage(null);
    try {
      const res = await setPassbookBaseline({ date: baselineDate, scope });
      setMessage({
        text: `Starting point set for ${res.data.set} member(s).`,
        ok: true,
      });
      load();
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Couldn't set the starting point.",
        ok: false,
      });
    } finally {
      setBusy("");
    }
  };

  const makeSheets = async () => {
    setBusy("sheets");
    setMessage(null);
    try {
      const res = await getPassbookSheets(
        chosen.map((m) => m.id),
        to,
      );
      const sheets = res.data.sheets.filter((s) => s.count > 0);
      if (sheets.length === 0) {
        setMessage({
          text: "Nothing new to print for the members you chose.",
          ok: false,
        });
        return;
      }
      downloadPassbookPDF(sheets, user?.cooperative_name, to);
      const expected = {};
      sheets.forEach((s) => {
        expected[s.member.id] = s.expected;
      });
      setBatch({ ids: sheets.map((s) => s.member.id), to, expected });
      setMessage({
        text: `PDF downloaded with ${sheets.length} sheet(s). When the passbooks have been updated, mark them below.`,
        ok: true,
      });
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Couldn't prepare the sheets.",
        ok: false,
      });
    } finally {
      setBusy("");
    }
  };

  const markBatch = async () => {
    const ok = window.confirm(
      `Mark ${batch.ids.length} passbook(s) as updated up to ${fmt(batch.to)}?\n\nDo this only after the passbooks have actually been updated.`,
    );
    if (!ok) return;
    setBusy("mark");
    setMessage(null);
    try {
      const res = await markPassbooks({
        member_ids: batch.ids,
        to: batch.to,
        expected: batch.expected,
      });
      const skipped = res.data.changed;
      setMessage({
        text:
          `${res.data.marked} passbook(s) marked as updated.` +
          (skipped.length > 0
            ? ` Not marked, because new entries were recorded after printing: ${skipped.join(", ")}. Print their sheets again.`
            : ""),
        ok: skipped.length === 0,
      });
      setBatch(null);
      setSelected({});
      load();
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Couldn't mark them.",
        ok: false,
      });
    } finally {
      setBusy("");
    }
  };

  if (!data && !message) return <p className="text-gray-500">Loading...</p>;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Passbook Updates</h2>

      <Card>
        <ol className="text-sm text-gray-600 list-decimal pl-5 space-y-1">
          <li>
            Choose the members and download their update sheets (one page each).
          </li>
          <li>Officers copy the new entries into each passbook.</li>
          <li>
            Click <strong>Mark as updated</strong>, so the next sheet starts
            where this one ended.
          </li>
        </ol>
      </Card>

      {unsetCount > 0 && (
        <Card>
          <h3 className="font-semibold mb-1">First, set a starting point</h3>
          <p className="text-sm text-gray-500 mb-3">
            {unsetCount} member(s) have no starting point yet. Enter the date
            their passbooks were last brought up to date, for example the end of
            last month. Only entries after that date will appear on their
            sheets.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs text-gray-500 block">
                Passbooks are up to date as at
              </label>
              <input
                type="date"
                value={baselineDate}
                onChange={(e) => setBaselineDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <Button
              onClick={setStartingPoint}
              disabled={busy === "baseline" || !baselineDate}
            >
              {busy === "baseline"
                ? "Setting..."
                : `Set for ${unsetCount} member(s)`}
            </Button>
          </div>
        </Card>
      )}

      {message && (
        <p
          className={`text-sm rounded-md px-4 py-2 border ${message.ok ? "text-green-700 bg-green-50 border-green-200" : "text-red-700 bg-red-50 border-red-200"}`}
        >
          {message.text}
        </p>
      )}

      {batch && (
        <Card>
          <p className="text-sm text-gray-700 mb-3">
            Sheets for <strong>{batch.ids.length}</strong> member(s) were
            downloaded. Once their passbooks are updated:
          </p>
          <div className="flex gap-2">
            <Button onClick={markBatch} disabled={busy === "mark"}>
              {busy === "mark"
                ? "Marking..."
                : `Mark ${batch.ids.length} as updated`}
            </Button>
            <Button variant="secondary" onClick={() => setBatch(null)}>
              Not yet
            </Button>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <input
          placeholder="Search by name or member number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} flex-1 min-w-[200px]`}
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={inputClass}
        >
          <option value="new">With new entries ({withNew})</option>
          <option value="all">Everyone ({members.length})</option>
          <option value="unset">No starting point ({unsetCount})</option>
        </select>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          className={inputClass}
        >
          <option value="active">Active members</option>
          <option value="all">All members</option>
        </select>
        <div>
          <label className="text-xs text-gray-500 block">
            Sheets include entries up to
          </label>
          <input
            type="date"
            value={to}
            max={data?.today}
            onChange={(e) => setTo(e.target.value)}
            className={inputClass}
          />
        </div>
        <Button
          onClick={makeSheets}
          disabled={chosen.length === 0 || busy === "sheets"}
        >
          {busy === "sheets"
            ? "Preparing..."
            : `Download PDF (${chosen.length})`}
        </Button>
      </div>

      {!data ? (
        <p className="text-gray-500">Loading...</p>
      ) : shown.length === 0 ? (
        <p className="text-gray-500">
          {filter === "new"
            ? "No member has new entries since their passbook was last updated."
            : "No members match."}
        </p>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-auto max-h-[62vh]">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-gray-50">
              <tr className="text-gray-500 text-xs uppercase border-b border-gray-200">
                <th className="py-2 px-3 w-10">
                  <input
                    type="checkbox"
                    checked={allShownChosen}
                    onChange={toggleAll}
                    aria-label="Select all shown"
                  />
                </th>
                <th className="py-2 px-3">Member</th>
                <th className="py-2 px-3 whitespace-nowrap">
                  Passbook updated to
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap">
                  New entries
                </th>
                <th className="py-2 px-3">Notes</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => {
                const canPick = m.baseline && m.new_count > 0;
                return (
                  <tr key={m.id} className="border-b border-gray-50">
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={!!selected[m.id]}
                        disabled={!canPick}
                        onChange={() => toggle(m.id)}
                      />
                    </td>
                    <td className="py-2 px-3">
                      <span className="font-medium">{m.full_name}</span>
                      <p className="text-xs text-gray-400">
                        {m.member_number
                          ? `No. ${m.member_number}`
                          : "No number"}
                      </p>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-gray-600">
                      {m.baseline ? (
                        fmt(m.passbook_to)
                      ) : (
                        <span className="text-amber-700">Not set</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {m.baseline ? (
                        m.new_count > 0 ? (
                          <span className="font-medium">{m.new_count}</span>
                        ) : (
                          <span className="text-gray-300">0</span>
                        )
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {m.bf_changed && (
                        <span
                          className="text-xs bg-amber-100 text-amber-700 rounded-full px-2 py-0.5"
                          title="An entry dated before the last update was added, changed or deleted. Compare the brought-forward balance with the passbook."
                        >
                          Earlier entry changed
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default PassbookPage;
