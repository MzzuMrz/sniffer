/* Watchlists & alerts: "what changed since last time?". The answer first (the alerts, as a dated log,
   the new ones lit), then what is being watched and with which rule, and last, folded until needed, the
   form to watch something else. One task at a time, in the order a returning reader has them. */
import { useState } from "react";
import { WATCH_RULES } from "../contract.js";
import { Evs, Tag } from "../components/ui.jsx";

export function Watchlists({ ctx, app }) {
  const { watches, alerts } = ctx;
  const { kind, rule, draftTarget, error } = app.watch;
  const [removing, setRemoving] = useState(null);
  const unseen = alerts.filter(a => !a.seen).length;

  function submit(e) {
    e.preventDefault();
    app.addWatch({ kind, target: draftTarget, rule });
  }
  async function remove(id) {
    setRemoving(id);
    await app.removeWatch(id);
    setRemoving(null);
  }

  return (
    <>
      <div className="mod-head">{unseen ? <Tag on>{`${unseen} new`}</Tag> : <Tag>all seen</Tag>}</div>
      <p className="mod-sub">Tokens, wallets and accounts saved from this case, and the changes that fired an alert.</p>

      <section className="tool-block" aria-label="Alerts">
        <div className="block-head">
          <span className="label">Alerts · UTC</span>
          {unseen ? <button className="cmd" type="button" id="alerts-seen" onClick={app.markAlertsSeen}>mark all seen</button> : null}
        </div>
        {alerts.length ? (
          <ol className="log alerts console-log">
            {alerts.map(a => (
              <li key={a.id} className={a.seen ? "seen" : ""}>
                <time>{a.at}</time>
                <span>{a.seen ? null : <><Tag on>new</Tag>{" "}</>}{a.text}<Evs ids={a.ev} /></span>
              </li>
            ))}
          </ol>
        ) : <p className="dim">No alert has fired yet.</p>}
      </section>

      <section className="tool-block" aria-label="Watching">
        <span className="label">Watching</span>
        <div className="table-scroll">
          <table className="term">
            <thead><tr><th>Item</th><th>Alert when</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {watches.length ? watches.map(w => (
                <tr key={w.id}>
                  <td className="k">{w.target}</td>
                  <td>{w.rule}</td>
                  <td className="k">
                    <button className="cmd" type="button" data-unwatch={w.id} aria-label={`Stop watching ${w.target}`}
                      disabled={removing === w.id} onClick={() => remove(w.id)}>remove</button>
                  </td>
                </tr>
              )) : <tr><td colSpan={3} className="dim">Nothing watched yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* Adding is the rarer task: folded, and open by itself while nothing is watched. */}
      <details className="tool-block fold" open={watches.length === 0 || Boolean(error) || undefined}>
        <summary className="cmd">[+] watch something else</summary>
        <form className="row-form" id="watch-form" autoComplete="off" onSubmit={submit}>
          <select className="field" id="watch-kind" aria-label="What to watch" value={kind} onChange={e => app.setWatchKind(e.target.value)}>
            {Object.keys(WATCH_RULES).map(k => <option key={k} value={k}>{k}</option>)}
          </select>
          <input className="field" id="watch-target" placeholder="$TICKER, address or @account" aria-label="Target"
            value={draftTarget} onChange={e => app.setWatchTarget(e.target.value)} />
          <select className="field" id="watch-rule" aria-label="Alert rule" value={rule} onChange={e => app.setWatchRule(e.target.value)}>
            {WATCH_RULES[kind].map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <button className="btn small" type="submit">Add watch</button>
        </form>
        {error ? <p className="ca-error" role="alert">{error}</p> : null}
      </details>
    </>
  );
}
