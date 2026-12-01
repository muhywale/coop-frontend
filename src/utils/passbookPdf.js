import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const num = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const blank = (n) => (n ? num(n) : "");
const fmt = (s) => {
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
};

const right = (count, first) => {
  const styles = {};
  for (let i = first; i < first + count; i++) styles[i] = { halign: "right" };
  return styles;
};

// One page (or more, for a long sheet) per member
export function downloadPassbookPDF(sheets, cooperativeName, to) {
  const doc = new jsPDF();
  const width = doc.internal.pageSize.getWidth();
  const printed = new Date().toLocaleDateString();
  const styles = { fontSize: 8, cellPadding: 1.6 };
  const headStyles = { fillColor: [47, 126, 216], fontSize: 8 };

  sheets.forEach((s, index) => {
    if (index > 0) doc.addPage();
    let y = 16;

    doc.setFontSize(14);
    doc.text(cooperativeName || "Cooperative", width / 2, y, {
      align: "center",
    });
    doc.setFontSize(11);
    doc.text("Passbook update", width / 2, y + 7, { align: "center" });
    y += 17;

    doc.setFontSize(10);
    doc.text(
      `${s.member.full_name}${s.member.member_number ? `    No. ${s.member.member_number}` : ""}`,
      14,
      y,
    );
    y += 5;
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text(
      `Entries after ${fmt(s.from)}, up to ${fmt(s.to)}. Printed ${printed}.`,
      14,
      y,
    );
    doc.setTextColor(0);
    y += 6;

    if (s.bf_changed) {
      doc.setTextColor(200, 30, 30);
      doc.setFontSize(8);
      doc.text(
        "Note: an earlier entry was added, changed or deleted since the last update. Check the brought-forward balances against the passbook.",
        14,
        y,
        { maxWidth: width - 28 },
      );
      doc.setTextColor(0);
      y += 9;
    }

    const heading = (text) => {
      if (y > 262) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(9);
      doc.setFont(undefined, "bold");
      doc.text(text, 14, y);
      doc.setFont(undefined, "normal");
      y += 2;
    };
    const after = () => {
      y = doc.lastAutoTable.finalY + 6;
    };

    s.savings.forEach((b) => {
      heading(`Savings: ${b.product} (NGN)`);
      autoTable(doc, {
        startY: y,
        head: [["Date", "Particulars", "Paid in", "Withdrawn", "Balance"]],
        body: [
          ["", "Balance brought forward", "", "", num(b.bf)],
          ...b.lines.map((l) => [
            fmt(l.date),
            l.label,
            blank(l.paid_in),
            blank(l.withdrawn),
            num(l.balance),
          ]),
        ],
        styles,
        headStyles,
        margin: { left: 14, right: 14 },
        columnStyles: right(3, 2),
      });
      after();
    });

    s.loans.forEach((b) => {
      heading(`Loan: ${b.product} (NGN)`);
      autoTable(doc, {
        startY: y,
        head: [
          ["Date", "Particulars", "Loan / interest", "Repaid", "Balance owed"],
        ],
        body: [
          ["", "Balance brought forward", "", "", num(b.bf)],
          ...b.lines.map((l) => [
            fmt(l.date),
            l.label,
            blank(l.debit),
            blank(l.credit),
            num(l.balance),
          ]),
        ],
        styles,
        headStyles,
        margin: { left: 14, right: 14 },
        columnStyles: right(3, 2),
      });
      after();
    });

    if (s.other.length > 0) {
      heading("Other payments: interest, fines and fees (NGN)");
      autoTable(doc, {
        startY: y,
        head: [["Date", "Particulars", "Amount"]],
        body: s.other.map((o) => [fmt(o.date), o.product, num(o.amount)]),
        styles,
        headStyles,
        margin: { left: 14, right: 14 },
        columnStyles: right(1, 2),
      });
      after();
    }

    heading(`Balances after these entries, as at ${fmt(s.to)} (NGN)`);
    const rows = [
      ...s.summary.savings.map((b) => [
        `Savings: ${b.product}`,
        num(b.balance),
      ]),
      ["Total savings", num(s.summary.savings_total)],
      ...s.summary.loans.map((b) => [
        `Loan owed: ${b.product}`,
        num(b.balance),
      ]),
      ["Total owed on loans", num(s.summary.loans_total)],
    ];
    autoTable(doc, {
      startY: y,
      body: rows,
      styles,
      margin: { left: 14, right: 14 },
      columnStyles: right(1, 1),
      didParseCell: (hook) => {
        if (hook.section === "body" && /^Total/.test(rows[hook.row.index][0]))
          hook.cell.styles.fontStyle = "bold";
      },
    });
    after();

    if (y > 252) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(8);
    doc.text(
      "Passbook updated by: ______________________        Date: ______________",
      14,
      y + 8,
    );
    doc.text(
      "Checked by: ______________________        Member: ______________________",
      14,
      y + 17,
    );
  });

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(`Page ${i} of ${total}`, width - 14, 290, { align: "right" });
  }

  doc.save(`passbook-updates-${to}.pdf`);
}
