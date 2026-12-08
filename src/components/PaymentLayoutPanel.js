import React, { useState } from "react";
import Button from "./ui/Button";

const selectClass =
  "w-full border border-gray-300 rounded-md px-3 py-2 text-sm";
const CATEGORY = { savings: "Savings", other: "Fees", loan: "Loan" };

function PaymentLayoutPanel({
  products,
  config,
  onChange,
  layouts,
  layoutId,
  dirty,
  busy,
  message,
  onSaveAs,
  onUpdate,
  onDelete,
  onMakeDefault,
  onClose,
}) {
  const [name, setName] = useState("");

  const defaultIds = products.map((p) => p.id);
  const visibleIds = config.columns || defaultIds;
  const hiddenIds = defaultIds.filter((id) => !visibleIds.includes(id));
  const byId = new Map(products.map((p) => [p.id, p]));
  const current = layouts.find((l) => String(l.id) === String(layoutId));

  const set = (patch) => onChange({ ...config, ...patch });

  const toggle = (id) => {
    if (visibleIds.includes(id)) {
      if (visibleIds.length === 1) return; // always keep at least one column
      set({ columns: visibleIds.filter((x) => x !== id) });
    } else {
      set({ columns: [...visibleIds, id] });
    }
  };

  const move = (id, direction) => {
    const from = visibleIds.indexOf(id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= visibleIds.length) return;
    const next = [...visibleIds];
    [next[from], next[to]] = [next[to], next[from]];
    set({ columns: next });
  };

  const handleSaveAs = async () => {
    const ok = await onSaveAs(name);
    if (ok) setName("");
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Arrange the columns</h3>
          <p className="text-xs text-gray-500">
            Tick the columns your paper schedule has and put them in the same
            order. Unticked columns are left out of the sheet.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto border border-gray-100 rounded-md px-3">
            {[...visibleIds, ...hiddenIds].map((id) => {
              const p = byId.get(id);
              if (!p) return null;
              const shown = visibleIds.includes(id);
              const position = visibleIds.indexOf(id);
              return (
                <li key={id} className="flex items-center gap-2 py-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={shown}
                    onChange={() => toggle(id)}
                  />
                  <span className={`flex-1 ${shown ? "" : "text-gray-400"}`}>
                    {p.name}{" "}
                    <span className="text-xs text-gray-400">
                      {CATEGORY[p.category]}
                    </span>
                  </span>
                  {shown && (
                    <>
                      <button
                        type="button"
                        onClick={() => move(id, -1)}
                        disabled={position === 0}
                        className="px-2 text-gray-500 hover:text-gray-800 disabled:opacity-30"
                        aria-label="Move left"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => move(id, 1)}
                        disabled={position === visibleIds.length - 1}
                        className="px-2 text-gray-500 hover:text-gray-800 disabled:opacity-30"
                        aria-label="Move right"
                      >
                        ↓
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => set({ columns: null })}
            className="text-xs text-primary-600 hover:underline mt-2"
          >
            Show every column in the standard order
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-gray-500 block">
              Members listed
            </label>
            <select
              value={config.member_order}
              onChange={(e) => set({ member_order: e.target.value })}
              className={selectClass}
            >
              <option value="name">A to Z by name</option>
              <option value="number">By member number</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 block">Member number</label>
            <select
              value={config.number_style}
              onChange={(e) => set({ number_style: e.target.value })}
              className={selectClass}
            >
              <option value="combined">Next to the name</option>
              <option value="separate">In its own column</option>
              <option value="none">Don't show it</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 block">
              When you press Enter
            </label>
            <select
              value={config.enter_moves}
              onChange={(e) => set({ enter_moves: e.target.value })}
              className={selectClass}
            >
              <option value="down">Move down to the next member</option>
              <option value="right">
                Move across to the next column, then the next member
              </option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={config.show_sn}
              onChange={(e) => set({ show_sn: e.target.checked })}
            />
            Show a serial number (S/N) column
          </label>
        </div>
      </div>

      <div className="border-t border-gray-100 pt-4 space-y-3">
        <p className="text-sm font-medium">
          Save this arrangement
          {dirty ? (
            <span className="ml-2 text-xs font-normal text-amber-700">
              (not saved yet)
            </span>
          ) : null}
        </p>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[180px] max-w-xs">
            <label className="text-xs text-gray-500 block">
              Save as a new layout
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              placeholder="e.g. Monthly sheet"
              className={selectClass}
            />
          </div>
          <Button
            variant="secondary"
            onClick={handleSaveAs}
            disabled={busy || !name.trim()}
          >
            Save as new
          </Button>
        </div>

        {current && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={onUpdate} disabled={busy || !dirty}>
              Update “{current.name}”
            </Button>
            {current.is_default ? (
              <Button
                variant="secondary"
                onClick={() => onMakeDefault("none")}
                disabled={busy}
              >
                Stop using it as the default
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => onMakeDefault(current.id)}
                disabled={busy}
              >
                Make it the default
              </Button>
            )}
            <Button variant="danger" onClick={onDelete} disabled={busy}>
              Delete it
            </Button>
          </div>
        )}

        {message && (
          <p
            className={`text-sm ${message.ok ? "text-green-600" : "text-red-600"}`}
          >
            {message.text}
          </p>
        )}
        <p className="text-xs text-gray-500">
          Layouts are shared by everyone who records payments for this
          cooperative. The default opens first for each of them.
        </p>
      </div>
    </div>
  );
}

export default PaymentLayoutPanel;
