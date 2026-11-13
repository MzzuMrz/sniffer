import { useState } from "react";
import { WATCH_RULES } from "../contract.js";
import { St, Evs } from "../components/ui.jsx";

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
      <div className="mod-head">
        <h3>Watchlists &amp; alerts</h3>{unseen ? <St kind="detected">{`${unseen} new`}</St> : <St kind="clear">all seen</St>}
      </div>
      <p className="mod-sub">Tokens, wallets and accounts saved from this case, with the changes that trigger an alert.</p>
      <div className="grid2">
        <div className="panel">
          <span className="label">Watching</span>
          <div className="table-scroll">
            <table className="term">
              <thead><tr><th>Item</th><th>Alert when</th><th></th></tr></thead>
              <tbody>
                {watches.length ? watches.map(w => (
                  <tr key={w.id}>
                    <td className="k">{w.target}</td>
                    <td>{w.rule}</td>
                    <td className="k">
                      <button className="btn ghost small" type="button" data-unwatch={w.id} aria-label={`Stop watching ${w.target}`}
                        disabled={removing === w.id} onClick={() => remove(w.id)}>Remove</button>
                    </td>
                  </tr>
                )) : <tr><td colSpan={3} className="dim">Nothing watched yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <form className="row-form" id="watch-form" style={{ marginTop: "16px" }} autoComplete="off" onSubmit={submit}>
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
        </div>
        <div className="panel">
          <div className="toolbar" style={{ marginBottom: "12px" }}>
            <span className="label grow" style={{ margin: 0 }}>Recent alerts</span>
            {unseen ? <button className="btn ghost small" type="button" id="alerts-seen" onClick={app.markAlertsSeen}>Mark all seen</button> : null}
          </div>
          <ul className="list">
            {alerts.map(a => (
              <li key={a.id} className={a.seen ? "seen" : ""}>
                <span className="dim">{a.at}</span>
                <span>{a.seen ? null : <><St kind="detected">new</St>{" "}</>}{a.text}<Evs ids={a.ev} /></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
