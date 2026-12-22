import React, { useState, useEffect } from "react";
import { getMemberStatus } from "../api/api";
import Button from "./ui/Button";

const num = (v) => parseFloat(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) =>
  `₦${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmt = (s) => new Date(`${s}T00:00:00`).toLocaleDateString();

function LoanSplitModal({
  member,
  product,
  total,
  existing,
  onApply,
  onClose,
}) {
  const [loans, setLoans] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    getMemberStatus(member.id)
      .then((res) => {
        const mine = res.data.loans
          .filter((l) => l.product_id === product.id)
          .sort(
            (a, b) => a.date_issued.localeCompare(b.date_issued) || a.id - b.id,
          );
        setLoans(mine);

        // Start from the split already chosen, else share the amount in the sheet, oldest loan first
        const start = {};
        if (existing && existing.length > 0) {
          existing.forEach((s) => {
            start[s.loan_id] = String(s.amount);
          });
        } else {
          let left = num(total);
          mine.forEach((l) => {
            const part = Math.min(left, l.outstanding);
            if (part > 0) {
              start[l.id] = String(round2(part));
              left = round2(left - part);
            }
          });
        }
        setAmounts(start);
      })
      .catch(() => setError("Couldn't load this member's loans."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member.id, product.id]);

  const sum = loans
    ? round2(loans.reduce((s, l) => s + num(amounts[l.id]), 0))
    : 0;
  const tooMuch = loans
    ? loans.some((l) => num(amounts[l.id]) > l.outstanding + 0.005)
    : false;

  const apply = () => {
    const list = loans
      .filter((l) => num(amounts[l.id]) > 0)
      .map((l) => ({ loan_id: l.id, amount: round2(num(amounts[l.id])) }));
    onApply(list, sum);
  };

  return (
    <div
      className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-lg p-5 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-semibold">{product.name}: split the repayment</h3>
        <p className="text-sm text-gray-500 mb-3">{member.full_name}</p>

        {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
        {!loans && !error && (
          <p className="text-gray-500 text-sm">Loading...</p>
        )}
        {loans && loans.length === 0 && (
          <p className="text-sm text-gray-600">
            This member has no running loan of this type.
          </p>
        )}

        {loans && loans.length > 0 && (
          <>
            <ul className="divide-y divide-gray-100">
              {loans.map((l) => (
                <li key={l.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm">
                      <p className="font-medium">
                        Loan of {fmt(l.date_issued)}
                      </p>
                      <p className="text-xs text-gray-500">
                        Total {money(l.total_owed)} · repaid {money(l.repaid)}
                        {l.last_payment_date
                          ? ` · last paid ${fmt(l.last_payment_date)}`
                          : ""}
                      </p>
                      <p className="text-xs text-red-600">
                        Owes {money(l.outstanding)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAmounts({
                            ...amounts,
                            [l.id]: String(l.outstanding),
                          })
                        }
                        className="text-xs text-primary-600 hover:underline"
                      >
                        Full
                      </button>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={l.outstanding}
                        value={amounts[l.id] ?? ""}
                        onChange={(e) =>
                          setAmounts({ ...amounts, [l.id]: e.target.value })
                        }
                        className="w-28 border border-gray-300 rounded px-2 py-1 text-right text-sm"
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex justify-between text-sm font-semibold border-t border-gray-200 pt-3 mt-1">
              <span>Total repayment</span>
              <span>{money(sum)}</span>
            </div>
            {tooMuch && (
              <p className="text-xs text-red-600 mt-1">
                An amount is more than that loan owes.
              </p>
            )}

            <div className="flex flex-wrap gap-2 mt-4">
              <Button onClick={apply} disabled={tooMuch || sum <= 0}>
                Apply
              </Button>
              {existing && existing.length > 0 && (
                <Button variant="secondary" onClick={() => onApply(null, 0)}>
                  Remove split
                </Button>
              )}
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </>
        )}
        {(!loans || loans.length === 0) && (
          <div className="mt-4">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default LoanSplitModal;
