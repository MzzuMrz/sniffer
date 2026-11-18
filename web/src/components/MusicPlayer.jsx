/* The music player: a "music" word at the bottom right opens a small window in the manner of a 90s desktop
   player (a title bar to drag it by, an LCD with the time, the scrolling title and a bar analyzer, a seek bar,
   the controls, the volume, and a playlist that folds). It lives over both stages, so the music goes on when
   the page moves from the gate to the case.
   The songs are the files in web/music/ (see its README): the build picks them up, nothing to register. */
import { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion, readStored, writeStored } from "../lib/env.js";
import "./music-player.css";

const FILES = import.meta.glob("../../music/*.{mp3,ogg,opus,m4a,wav,flac}", { eager: true, query: "?url", import: "default" });
/* "01 - artist - song.mp3" → "artist - song": a leading number only orders the list. */
const titleOf = path => decodeURIComponent(path.split("/").pop())
  .replace(/\.[^.]+$/, "")
  .replace(/^\d+\s*[-_.)]\s*/, "")
  .replace(/_/g, " ");
export const TRACKS = Object.keys(FILES).sort((a, b) => a.localeCompare(b)).map(path => ({ title: titleOf(path), url: FILES[path] }));

const POS_KEY = "sniffer-player-pos", SHUF_KEY = "sniffer-player-shuffle";
const W = 280, H_MIN = 132;
const mmss = s => (Number.isFinite(s) ? `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "--:--");
const clampPos = (x, y, h) => ({
  x: Math.min(Math.max(x, 4), Math.max(4, innerWidth - W - 4)),
  y: Math.min(Math.max(y, 4), Math.max(4, innerHeight - h - 4))
});

/** The analyzer: block bars drawn on a canvas from the audio's frequencies (still bars when paused). */
function useAnalyzer(audio, canvas, playing) {
  const graph = useRef(null);
  useEffect(() => {
    if (!playing || !audio.current || !canvas.current) return undefined;
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return undefined;
    if (!graph.current) {
      try {
        const ctx = new Ctx();
        const src = ctx.createMediaElementSource(audio.current);
        const an = ctx.createAnalyser();
        an.fftSize = 64;
        src.connect(an); an.connect(ctx.destination);
        graph.current = { ctx, an, data: new Uint8Array(an.frequencyBinCount) };
      } catch { return undefined; }
    }
    const { ctx, an, data } = graph.current;
    if (ctx.state === "suspended") ctx.resume();
    const c = canvas.current, g = c.getContext("2d");
    const color = getComputedStyle(c).color;
    let raf = 0;
    const BARS = 14, CELL = 3;
    const draw = () => {
      an.getByteFrequencyData(data);
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = color;
      const bw = Math.floor(c.width / BARS);
      for (let i = 0; i < BARS; i++) {
        const v = data[Math.floor((i / BARS) * data.length * 0.8)] / 255;
        const cells = Math.round(v * Math.floor(c.height / CELL));
        for (let k = 0; k < cells; k++) g.fillRect(i * bw, c.height - (k + 1) * CELL, bw - 1, CELL - 1);
      }
      raf = requestAnimationFrame(draw);
    };
    if (!prefersReducedMotion()) draw();
    return () => cancelAnimationFrame(raf);
  }, [playing, audio, canvas]);
}

/**
 * @param {{ corner?: "gate" | "stage" }} props  where the word sits: on the stage it leaves room for the toys
 */
export function MusicPlayer({ corner = "gate" }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(false);
  const [at, setAt] = useState(() => (readStored(SHUF_KEY) !== "off" && TRACKS.length > 1 ? Math.floor(Math.random() * TRACKS.length) : 0));
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(NaN);
  const [volume, setVolume] = useState(0.7);
  /* Shuffle is on by default (the list is long and ordered): the next song is any other one. */
  const [shuffle, setShuffle] = useState(() => readStored(SHUF_KEY) !== "off");
  const history = useRef([]);
  const [pos, setPos] = useState(() => {
    try { const p = JSON.parse(readStored(POS_KEY) || "null"); if (p && Number.isFinite(p.x)) return p; } catch { /* none stored */ }
    return null;
  });
  const audio = useRef(null);
  const canvas = useRef(null);
  const win = useRef(null);
  const track = TRACKS[at];
  useAnalyzer(audio, canvas, playing);

  /* A first place: over the word, at the bottom right; then wherever it was dragged. */
  useEffect(() => {
    if (!open || pos) return;
    setPos(clampPos(innerWidth - W - 16, innerHeight - (win.current?.offsetHeight || H_MIN) - 80, win.current?.offsetHeight || H_MIN));
  }, [open, pos]);
  useEffect(() => {
    const onResize = () => setPos(p => (p ? clampPos(p.x, p.y, win.current?.offsetHeight || H_MIN) : p));
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume]);

  const play = useCallback(async () => {
    const a = audio.current;
    if (!a || !track) return;
    try { await a.play(); setPlaying(true); } catch { setPlaying(false); }
  }, [track]);
  const pause = () => { audio.current?.pause(); setPlaying(false); };
  const stop = () => { const a = audio.current; if (a) { a.pause(); a.currentTime = 0; } setPlaying(false); setTime(0); };
  const go = useCallback((i, keepPlaying = playing, back = false) => {
    if (!TRACKS.length) return;
    if (!back) history.current.push(at);
    setAt((i + TRACKS.length) % TRACKS.length);
    setTime(0);
    if (keepPlaying) setTimeout(() => audio.current?.play().then(() => setPlaying(true)).catch(() => setPlaying(false)), 0);
  }, [playing, at]);

  /* Next: any other song when shuffling, the following one otherwise. Previous: the one played before. */
  const next = useCallback((keepPlaying = playing) => {
    if (shuffle && TRACKS.length > 1) {
      let i = at;
      while (i === at) i = Math.floor(Math.random() * TRACKS.length);
      go(i, keepPlaying);
    } else go(at + 1, keepPlaying);
  }, [shuffle, at, go, playing]);
  const prev = () => {
    if (time > 3 && audio.current) { audio.current.currentTime = 0; return; }
    if (shuffle && history.current.length) go(history.current.pop(), playing, true);
    else go(at - 1, playing, true);
  };
  const toggleShuffle = () => setShuffle(v => { writeStored(SHUF_KEY, v ? "off" : "on"); return !v; });

  /* Dragging by the title bar: the window follows the pointer and stays on screen. */
  const drag = e => {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    const start = { px: e.clientX, py: e.clientY, x: pos?.x ?? 0, y: pos?.y ?? 0 };
    const h = win.current?.offsetHeight || H_MIN;
    const move = ev => setPos(clampPos(start.x + ev.clientX - start.px, start.y + ev.clientY - start.py, h));
    const up = () => {
      removeEventListener("pointermove", move);
      setPos(p => { if (p) writeStored(POS_KEY, JSON.stringify(p)); return p; });
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up, { once: true });
  };

  const marquee = track ? `${at + 1}. ${track.title} (${mmss(length)})` : "no songs yet: put them in web/music";

  return (
    <>
      <audio ref={audio} src={track?.url} preload="metadata"
        onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setLength(e.currentTarget.duration)}
        onEnded={() => next(true)} />
      <button type="button" className={`music-toggle at-${corner}`} aria-expanded={open} aria-controls="music-player"
        onClick={() => setOpen(o => !o)} title="music">{playing ? "music ♪" : "music"}</button>
      {open ? (
        <section className="music-player" id="music-player" ref={win} aria-label="Music player"
          style={pos ? { transform: `translate(${pos.x}px, ${pos.y}px)` } : { visibility: "hidden" }}>
          <header className="mp-title" onPointerDown={drag}>
            <span className="mp-name">SNIFFER·AMP</span>
            <span className="mp-grip" aria-hidden="true" />
            <button type="button" className="mp-x" aria-label="Close the player" onClick={() => setOpen(false)}>×</button>
          </header>
          <div className="mp-lcd">
            <div className="mp-left">
              <span className="mp-state" aria-hidden="true">{playing ? "▶" : time > 0 ? "‖" : "■"}</span>
              <span className="mp-time" aria-label="Time">{mmss(time)}</span>
            </div>
            <div className="mp-right">
              <div className={prefersReducedMotion() ? "mp-marquee still" : "mp-marquee"} title={track?.title}>
                <span>{marquee}</span>{track && !prefersReducedMotion() ? <span aria-hidden="true">{`  ·  ${marquee}`}</span> : null}
              </div>
              <canvas ref={canvas} className="mp-bars" width="84" height="18" aria-hidden="true" />
            </div>
          </div>
          <input className="mp-seek" type="range" min="0" max={Number.isFinite(length) ? length : 0} step="0.1" value={time}
            aria-label="Position" disabled={!track}
            onChange={e => { if (audio.current) audio.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)); }} />
          <div className="mp-row">
            <div className="mp-ctrls">
              <button type="button" aria-label="Previous" disabled={!track} onClick={prev}>|◂</button>
              <button type="button" aria-label="Play" disabled={!track} onClick={play}>▸</button>
              <button type="button" aria-label="Pause" disabled={!track} onClick={pause}>‖</button>
              <button type="button" aria-label="Stop" disabled={!track} onClick={stop}>■</button>
              <button type="button" aria-label="Next" disabled={!track} onClick={() => next()}>▸|</button>
            </div>
            <input className="mp-vol" type="range" min="0" max="1" step="0.01" value={volume} aria-label="Volume"
              onChange={e => setVolume(Number(e.target.value))} />
            <button type="button" className="mp-sh" aria-pressed={shuffle} title={shuffle ? "Shuffle on: any song next" : "Shuffle off: in list order"}
              onClick={toggleShuffle}>SH</button>
            <button type="button" className="mp-pl" aria-expanded={list} onClick={() => setList(l => !l)}>PL</button>
          </div>
          {list ? (
            <ol className="mp-list">
              {TRACKS.length ? TRACKS.map((t, i) => (
                <li key={t.url}>
                  <button type="button" aria-current={i === at ? "true" : undefined} onClick={() => go(i, true)}>
                    <span className="n">{`${i + 1}.`}</span> {t.title}
                  </button>
                </li>
              )) : <li className="mp-empty">Put songs in <code>web/music/</code> and build again.</li>}
            </ol>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
