import { T } from "./Addr.jsx";

import { ledgerMagnitude, solAmount as sol } from "../lib/ledger.js";

export function CreatorActivity({ activity }) {
  if (!activity) return null;
  return <div className="panel">
    <span className="label">Allocation coverage</span>
    <p>Token transfers reached {activity.recipients.length} recipient addresses. Transfers are separate from observed direct sales.</p>
    <p className="dim">Direct sale history: {activity.direct_sales_complete ? "complete" : "incomplete"}. {activity.unresolved_recipients.length} recipients have unresolved onward activity or custody boundaries. No observed sale does not establish that no sale occurred.</p>
    {activity.receiver_sales.length > 0 ? <p>{activity.receiver_sales.length} downstream sale movements observed. Attribution uses token provenance bounds; it does not establish common ownership.</p> : null}
    {activity.recipients.filter(r => r.custody).map(r => <details key={r.address}>
      <summary><T>{r.address}</T> · {r.custody.category}</summary>
      <p><T>{r.custody.detail}</T></p>
      {r.custody.withdrawable_raw === "0" ? <p>No tokens withdrawable at the account read time.</p> : null}
      <p className="dim">Recipient cancellation: {r.custody.cancelable_by_recipient === true ? "enabled" : r.custody.cancelable_by_recipient === false ? "disabled" : "unverified"}; reassignment by recipient: {r.custody.transferable_by_recipient === true ? "enabled" : r.custody.transferable_by_recipient === false ? "disabled" : "unverified"}.</p>
      <p className="dim">Controller program: <T>{r.custody.controller_program}</T>. Read {r.custody.read_at}.</p>
    </details>)}
  </div>;
}

export function CreatorSolLedger({ ledger }) {
  if (!ledger) return null;
  return <div className="panel">
    <span className="label">Creator SOL reconciliation</span>
    <p>{ledger.from} to {ledger.to}. History coverage: {(ledger.coverage?.history_complete ?? ledger.complete) ? "complete" : "incomplete"} · {ledger.unresolved.length} unresolved balances or gaps between transactions.</p>
    <p>First recorded balance: {ledger.opening_raw === null ? "not read" : `${sol(ledger.opening_raw)} SOL`}. Last recorded balance: {ledger.closing_raw === null ? "not read" : `${sol(ledger.closing_raw)} SOL`}.</p>
    <ul>{ledgerMagnitude(ledger).map(text => <li key={text}>{text}</li>)}</ul>
    {ledger.coverage && <p className="dim">{ledger.coverage.compared_boundaries} ordered boundaries compared. {ledger.coverage.unverified_boundaries} order boundaries unverified. {ledger.coverage.missing_balance_transactions} observed transactions lack a creator balance pair.</p>}
    <details>
      <summary>{ledger.rows.length} recorded transactions · balances, fees and account closures</summary>
      {ledger.rows.map(row => <div key={row.signature} className="accounting-row">
        <p>{row.at} · {sol(row.pre)} → {sol(row.post)} SOL</p>
        <p className="dim">In {sol(row.transfer_in)}; out {sol(row.transfer_out)}; rent {sol(row.rent_paid)}; account closures {sol(row.close_received)}; wrapped {sol(row.wrapped)}; fees {sol(row.fees)} SOL.{(row.protocol_credit || row.protocol_debit) && ` Protocol credits ${sol(row.protocol_credit)} SOL, debits ${sol(row.protocol_debit)} SOL.`}</p>
        <p className="dim">Unexplained: {sol(row.unexplained)} SOL. Intervening gap: {row.discontinuity_known === false ? "order unverified" : `${sol(row.discontinuity)} SOL`}.{row.protocol_actions.includes("creator_fee_collection") ? " Includes creator fee collection." : ""}</p>
        <a href={`https://solscan.io/tx/${encodeURIComponent(row.signature)}`} target="_blank" rel="noopener noreferrer">Transaction ↗</a>
      </div>)}
    </details>
  </div>;
}
