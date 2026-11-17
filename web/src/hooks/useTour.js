/* Guided tour: walks the nine modules on a 128 BPM loop made from the promo's sound kit, four bars
   (7.5 s) per module. The clock is the audio clock when sound is on, so module changes stay on the
   downbeat. Timing, audio nodes and the progress bars live outside React state: they change every
   frame. React only hears about what the reader sees change (step, labels, paused). */
import { useEffect, useRef, useState } from "react";
import { MODULES } from "../contract.js";
import tourLoopUrl from "../../audio/tour_loop.mp3";

const TOUR_STEP = 7.5, TOUR_LOOP = 15, VOLUME = 0.9;

export const TOUR_CAPS = ["Read the token.", "Map the holders.", "Check the authorities.", "Trace the deployer.", "Follow the money.",
  "Read the history.", "Separate fact from suspicion.", "Watch what changes.", "Save the case."];

/**
 * @param {{ onStep: (moduleId: string) => void, appRef: { current: HTMLElement | null } }} options
 */
export function useTour({ onStep, appRef }) {
  /* The tour starts muted: sound is something a reader turns on, never something a page starts. */
  const [ui, setUi] = useState({ on: false, paused: false, step: -1, playLabel: "[>] Play tour", muteLabel: "Sound: off" });
  const progress = useRef([]);
  const hooks = useRef({ onStep, appRef });
  useEffect(() => { hooks.current = { onStep, appRef }; }, [onStep, appRef]);

  const [controls] = useState(() => {
    const t = { on: false, paused: false, muted: true, acc: 0, t0: 0, step: -1, raf: 0, ctx: null, gain: null, src: null, buf: null };
    const patch = p => setUi(u => ({ ...u, ...p }));
    const clockNow = () => (t.ctx ? t.ctx.currentTime : performance.now() / 1000);
    const elapsed = () => t.acc + (t.on && !t.paused ? clockNow() - t.t0 : 0);

    function startLoop() {
      if (!t.ctx || !t.buf || t.src) return;
      const src = t.ctx.createBufferSource();
      src.buffer = t.buf; src.loop = true; src.loopStart = 0; src.loopEnd = TOUR_LOOP;
      src.connect(t.gain);
      src.start(0, elapsed() % TOUR_LOOP);
      t.src = src;
    }

    function loadSound() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        t.ctx = new Ctx();
        t.gain = t.ctx.createGain();
        t.gain.gain.value = t.muted ? 0 : VOLUME;
        t.gain.connect(t.ctx.destination);
      } catch {
        t.ctx = null;
        patch({ muteLabel: "Sound: unavailable" });
        return;
      }
      fetch(tourLoopUrl)
        .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
        .then(data => t.ctx.decodeAudioData(data))
        .then(buf => { t.buf = buf; if (t.on) startLoop(); })
        .catch(() => patch({ muteLabel: "Sound: unavailable" }));
    }

    function frame() {
      const now = elapsed();
      const step = Math.floor(now / TOUR_STEP);
      if (step >= MODULES.length) { stop(true); return; }
      if (step !== t.step) {
        t.step = step;
        hooks.current.onStep(MODULES[step].id);
        patch({ step });
      }
      progress.current.forEach((bar, i) => {
        if (!bar) return;
        const k = i < step ? 1 : i > step ? 0 : (now - step * TOUR_STEP) / TOUR_STEP;
        bar.style.transform = `scaleX(${k})`;
      });
      t.raf = requestAnimationFrame(frame);
    }

    function play() {
      if (!t.ctx) loadSound();
      if (t.ctx && t.ctx.state === "suspended") t.ctx.resume();
      Object.assign(t, { on: true, paused: false, acc: 0, step: -1, t0: clockNow() });
      patch({ on: true, paused: false, playLabel: "[>] Restart tour" });
      startLoop();
      cancelAnimationFrame(t.raf);
      frame();
      hooks.current.appRef.current?.scrollIntoView({ block: "start" });
    }

    function pause() {
      if (!t.on) return;
      if (t.paused) {
        t.paused = false; t.t0 = clockNow();
        if (t.ctx) t.ctx.resume();
        frame();
      } else {
        t.acc = elapsed(); t.paused = true;
        if (t.ctx) t.ctx.suspend();
        cancelAnimationFrame(t.raf);
      }
      patch({ paused: t.paused });
    }

    /** Ends the tour. A no-op when it is not running, so any manual pick can call it. */
    function stop(finished = false) {
      if (!t.on) return;
      t.on = false;
      cancelAnimationFrame(t.raf);
      if (t.src) {
        const src = t.src, g = t.gain.gain, now = t.ctx.currentTime;
        g.setTargetAtTime(0, now, 0.15);
        setTimeout(() => { src.stop(); g.cancelScheduledValues(0); g.value = t.muted ? 0 : VOLUME; }, 700);
        t.src = null;
      }
      patch({ on: false, paused: false, playLabel: finished ? "[>] Replay tour" : "[>] Play tour" });
    }

    function toggleMute() {
      if (!t.ctx || !t.gain) return;
      t.muted = !t.muted;
      t.gain.gain.value = t.muted ? 0 : VOLUME;
      patch({ muteLabel: t.muted ? "Sound: off" : "Sound: on" });
    }

    function dispose() {
      t.on = false;
      cancelAnimationFrame(t.raf);
      try { t.src?.stop(); } catch { /* already stopped */ }
      t.src = null;
    }

    return { play, pause, stop, toggleMute, dispose };
  });

  useEffect(() => controls.dispose, [controls]);

  return { ...ui, ...controls, progress };
}
