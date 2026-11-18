/* The stage's foot, as a MUD's: its rule, then the one live prompt (Prompt.jsx) with the MOTD at its
   right. The MOTD is one line of process. It says what matters now, in this order: the result of the
   reader's last action, the tour, the build (or the place in line), and at rest what was read. It never
   carries the case's date (the meta line does). Only changes of state are announced: the clock ticks
   outside the announcement. While the prompt is open it takes the whole line; the MOTD steps out of
   sight and keeps announcing. The sheets (the prompt's, the build log l, the keys ?) open over the stage,
   above the line, without moving it. */
import { useEffect, useRef, useState } from "react";
import { LEVELS, MODULES } from "../contract.js";
import { GLYPH, NODES, TERMINAL, nodeLabel, nodeOf } from "../lib/nodes.js";
import { Key, St } from "./ui.jsx";
import { Prompt, PromptLine } from "./Prompt.jsx";
import { GLOSSARY } from "../lib/glossary.js";

const QUIET_MS = 15000;
const clock = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const hhmmss = at => new Date(at).toISOString().slice(11, 19);
const count = (statuses, s) => NODES.filter(n => statuses[n.id] === s).length;

/** The line's text, split where the meter goes (the meter is drawn, not read aloud). */
function lineOf({ app, tour, notice, now }) {
  const build = app.build;
  const running = Boolean(build && !build.doneAt);
  const done = NODES.filter(n => TERMINAL.includes(app.statuses[n.id])).length;
  const all = NODES.length;
  if (notice) return { text: notice };
  if (tour.on) {
    const n = NODES[tour.step];
    return { text: `TOUR ${tour.step + 1}/${NODES.length}${n ? ` · ${nodeLabel(n)}` : ""}${tour.paused ? " · PAUSED" : ""}`, tour: true };
  }
  if (running && build.queue?.state === "waiting") return { text: `IN LINE #${build.queue.position ?? "?"}`, since: build.startedAt };
  if (running) {
    const quiet = now - build.lastChangeAt > QUIET_MS ? " · NO CHANGE IN 15 S, STILL WORKING" : "";
    return { text: "READING ·", meter: `${"■".repeat(done)}${"□".repeat(all - done)}`, rest: ` ${done}/${all}${quiet}`, since: build.startedAt };
  }
  /* No case to report on: say so, and the way out. */
  if (app.caseError) return { text: `CASE ${app.caseId} NOT AVAILABLE · / ANALYZES ANOTHER` };
  if (!Object.keys(app.statuses).length) return { text: "" };
  const partial = count(app.statuses, "partial"), failed = count(app.statuses, "failed");
  return { text: `${done}/${all} READ${partial ? ` · ${partial} PARTIAL` : ""}${failed ? ` · ${failed} FAILED` : ""}` };
}

/**
 * @param {{ app: object, tour: object, notice: string, sheet: null | "keys" | "log",
 *           onSheet: (name: "keys" | "log") => void, onCloseSheet: () => void,
 *           keysOn: boolean, onKeysOn: (on: boolean) => void,
 *           prompt: { open: boolean, ref: { current: HTMLButtonElement | null }, onOpen: () => void, onClose: () => void,
 *                     onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }>, onCopyMint: () => void } }} props
 */
export function Motd({ app, tour, notice, sheet, onSheet, onCloseSheet, keysOn, onKeysOn, prompt }) {
  const running = Boolean(app.build && !app.build.doneAt);
  const [now, setNow] = useState(() => Date.now());
  /* The only thing on the stage that changes every second. */
  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const line = lineOf({ app, tour, notice, now });
  return (
    <div className="motd" id="motd">
      {sheet === "keys" ? <KeysSheet onClose={onCloseSheet} keysOn={keysOn} onKeysOn={onKeysOn} /> : null}
      {sheet === "log" ? <LogSheet build={app.build} onClose={onCloseSheet} /> : null}
      {/* The MUD's rule over its prompt, with what Sniffer is, in three words. */}
      <p className="sys-sep" aria-hidden="true"><span className="dash" /><span>{"<read-only>-<public data>-<no advice>---"}</span></p>
      <div className={prompt.open ? "motd-line prompting" : "motd-line"}>
        {/* The one live prompt: the host and the case, as a terminal names where you are, and what it does. */}
        {prompt.open
          ? <Prompt app={app} onInvestigate={prompt.onInvestigate} onClose={prompt.onClose} onCopyMint={prompt.onCopyMint} />
          : <PromptLine where={app.caseId} promptRef={prompt.ref} onOpen={prompt.onOpen} />}
        <span className="motd-text" role="status" id="motd-status">
          {line.text}{line.meter ? <span className="motd-meter" aria-hidden="true">{` ${line.meter}`}</span> : null}{line.rest}
        </span>
        {/* The prompt, open, has its own two commands (enter, esc); the line's come back when it closes. */}
        {line.since && !prompt.open ? <span className="motd-clock" id="motd-clock">{clock(now - line.since)}</span> : null}
        {prompt.open ? null : <span className="motd-cmds">
          {line.tour ? (
            <>
              <button className="cmd" type="button" onClick={tour.pause}><Key>t</Key>{tour.paused ? " resume" : " pause"}</button>
              <button className="cmd" type="button" disabled={tour.sound === "unavailable"} onClick={tour.toggleMute}><Key>m</Key>{` sound ${tour.sound}`}</button>
              <button className="cmd" type="button" onClick={() => tour.stop()}><Key>esc</Key> stop</button>
            </>
          ) : null}
          {/* The same commands whatever the build is doing: the line never reflows on its own. A phone has
              no keys to name, so it shows the word alone (as the bar does). */}
          {!line.tour ? (
            <>
              <button className="cmd" type="button" aria-expanded={sheet === "log"} onClick={() => onSheet("log")}><Key>l</Key> log</button>
              <button className="cmd" type="button" id="keys-btn" aria-expanded={sheet === "keys"} onClick={() => onSheet("keys")}><Key>?</Key> keys</button>
            </>
          ) : null}
        </span>}
      </div>
    </div>
  );
}

/** A sheet over the stage: a plain head (inversion is for regions) and esc. Focus comes in on open. */
function Sheet({ id, title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <section className="sheet motd-sheet" id={id} ref={ref} tabIndex={-1} aria-labelledby={`${id}-title`}>
      <div className="sheet-head">
        <h2 className="label" id={`${id}-title`}>{title}</h2>
        <button className="cmd" type="button" onClick={onClose}><Key>esc</Key><span className="short" aria-hidden="true">close</span><span className="sr-only">{` close ${title.toLowerCase()}`}</span></button>
      </div>
      {children}
    </section>
  );
}

const CHECKS = [
  ["detected", "an issue was found"],
  ["context", "needs context to read"],
  ["clear", "checked, no issue"],
  ["unverified", "could not be checked"]
];

const KEYS = [
  ["j / k", "next / previous node"],
  ["↑ ↓ home end", "move in the index, while it has focus"],
  ["1 – 7", "jump to a numbered node"],
  ["g / G", "first / last node"],
  ["enter", "from the index to the module"],
  ["e", "open the evidence of the line in focus"],
  ["[ / ]", "previous / next evidence in the module"],
  ["c", "copy the open evidence's citation"],
  ["/", "analyze another token"],
  ["y", "copy the mint"],
  ["w · x · t", "watch the token · export pdf · tour"],
  ["m", "tour sound, while it plays"],
  ["l", "build log"],
  ["?", "this sheet"],
  ["esc", "close the sheet, the prompt, the evidence, the tour"]
];

/** The keys, the shortcuts switch, what the glyphs and the evidence levels mean, and what Sniffer is not. */
function KeysSheet({ onClose, keysOn, onKeysOn }) {
  return (
    <Sheet id="sheet-keys" title="Keys" onClose={onClose}>
      {/* The keys on one side, the grammar on the other: both fit without scrolling on a laptop. */}
      <div className="keys-body">
      <div className="keys-col">
      <dl className="keys">
        {KEYS.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}
      </dl>
      <p>
        <button className="cmd" type="button" id="keys-switch" aria-pressed={keysOn} onClick={() => onKeysOn(!keysOn)}>
          single-key shortcuts<span aria-hidden="true">{keysOn ? " · on" : " · off"}</span>
        </button>
      </p>
      <p className="fine">Sniffer does not give financial advice or trading recommendations.</p>
      </div>
      <div className="keys-col">
      <span className="label">Status of a node</span>
      <ul className="glyphs">
        {/* A read node draws no mark: the sheet says so, first. */}
        <li><span className="glyph" aria-hidden="true">{" "}</span> read: no mark</li>
        {Object.entries(GLYPH).map(([s, g]) => <li key={s}><span className="glyph" aria-hidden="true">{g}</span> {s}</li>)}
      </ul>
      <span className="label">Evidence levels: the thread's line</span>
      <ul className="levels">
        {LEVELS.map(([k, d]) => <li key={k}><St kind={k} /> {d}</li>)}
      </ul>
      <span className="label">Checks</span>
      <ul className="levels" id="keys-checks">
        {CHECKS.map(([k, d]) => <li key={k}><St kind={k} /> {d}</li>)}
      </ul>
      <span className="label">Color, one meaning each</span>
      <ul className="levels" id="keys-colors">
        <li><span className="swatch" data-c="off" aria-hidden="true">■</span> [!] something looks off</li>
        <li><span className="swatch" data-c="unproven" aria-hidden="true">■</span> [~] needs context, or a partial read</li>
        <li><span className="swatch" data-c="thread" aria-hidden="true">■</span> a thread to pull: evidence, a source ↗</li>
        <li><span className="swatch" data-c="pulled" aria-hidden="true">■</span> the thread you pulled</li>
      </ul>
      <span className="label">Words</span>
      <dl className="words" id="keys-words">
        {Object.entries(GLOSSARY).map(([w, d]) => <div key={w}><dt>{w}</dt><dd>{d}</dd></div>)}
      </dl>
      </div>
      </div>
    </Sheet>
  );
}

/**
 * Every module that started or finished in this visit's build, and the queue, with the time it happened
 * (UTC, like every time on the stage). It opens on the latest entry and follows new ones while the
 * reader has not scrolled away from the end.
 */
function LogSheet({ build, onClose }) {
  const list = useRef(null);
  const pinned = useRef(true);
  const entries = build?.entries.length ?? 0;
  useEffect(() => {
    const box = list.current?.closest(".sheet");
    if (!box) return undefined;
    if (pinned.current) box.scrollTop = box.scrollHeight;
    const onScroll = () => { pinned.current = box.scrollHeight - box.scrollTop - box.clientHeight < 8; };
    box.addEventListener("scroll", onScroll);
    return () => box.removeEventListener("scroll", onScroll);
  }, [entries]);
  return (
    <Sheet id="sheet-log" title="Build log · UTC" onClose={onClose}>
      {build ? (
        <ol className="log console-log" id="build-entries" ref={list}>
          {build.entries.map((e, i) => <li key={`${e.at}-${i}`}><time>{hhmmss(e.at)}</time><span>{e.text}</span></li>)}
        </ol>
      ) : <p className="fine">Nothing was built in this visit: the case opened as the archive keeps it.</p>}
    </Sheet>
  );
}
