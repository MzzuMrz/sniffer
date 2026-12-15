const number = raw => BigInt(raw ?? "0");
const absolute = value => value < 0n ? -value : value;
export function solAmount(raw) {
  const value = number(raw), magnitude = absolute(value);
  const decimal = String(magnitude % 1_000_000_000n).padStart(9, "0").replace(/0+$/, "");
  return `${value < 0n ? "-" : ""}${magnitude / 1_000_000_000n}${decimal ? `.${decimal}` : ""}`;
}

export function ledgerTotals(ledger) {
  const series = field => ledger.rows.reduce((s, row) => {
    if (row[field] == null) return s;
    const raw = number(row[field]);
    return { count: s.count + Number(raw !== 0n), net: s.net + raw, gross: s.gross + absolute(raw) };
  }, { count: 0, net: 0n, gross: 0n });
  return { within: series("unexplained"), between: series("discontinuity") };
}
export function ledgerMagnitude(ledger) {
  const { within, between } = ledgerTotals(ledger);
  return [
    `${within.count} within transactions: ${solAmount(within.gross)} SOL gross absolute, ${solAmount(within.net)} SOL signed net.`,
    `${between.count} between balances: ${solAmount(between.gross)} SOL gross absolute, ${solAmount(between.net)} SOL signed net.`,
  ];
}
