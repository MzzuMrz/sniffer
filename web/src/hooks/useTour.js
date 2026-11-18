/* Guided tour: walks the nine modules on a 128 BPM loop made from the promo's sound kit, four bars
   (7.5 s) per module, in the contract's order. The clock is the audio clock when sound is on, so
   module changes stay on the downbeat. Timing and audio nodes live outside React state; React only
   hears about what the reader sees change (step, paused, sound), which the case's status line says. */
import { useEffect, useRef, useState } from "react";
import { MODULES } from "../contract.js";
import tourLoopUrl from "../../audio/tour_loop.mp3";

const TOUR_STEP = 7.5, TOUR_LOOP = 15, VOLUME = 0.9;

/**
 * @param {{ onStep: (moduleId: string) => void }} options
 */
export function useTour({ onStep }) {
  /* The tour starts muted: sound is something a reader turns on, never something a page starts. */
  const [ui, setUi] = useState({ on: false, paused: false, step: -1, sound: "off" });
  const hooks = useRef({ onStep });
  useEffect(() => { hooks.current = { onStep }; }, [onStep]);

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
        patch({ sound: "unavailable" });
        return;
      }
      fetch(tourLoopUrl)
        .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
        .then(data => t.ctx.decodeAudioData(data))
        .then(buf => { t.buf = buf; if (t.on) startLoop(); })
        .catch(() => patch({ sound: "unavailable" }));
    }

    function frame() {
      const now = elapsed();
      const step = Math.floor(now / TOUR_STEP);
      if (step >= MODULES.length) { stop(); return; }
      if (step !== t.step) {
        t.step = step;
        hooks.current.onStep(MODULES[step].id);
        patch({ step });
      }
      t.raf = requestAnimationFrame(frame);
    }

    function play() {
      if (!t.ctx) loadSound();
      if (t.ctx && t.ctx.state === "suspended") t.ctx.resume();
      Object.assign(t, { on: true, paused: false, acc: 0, step: -1, t0: clockNow() });
      patch({ on: true, paused: false });
      startLoop();
      cancelAnimationFrame(t.raf);
      frame();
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
    function stop() {
      if (!t.on) return;
      t.on = false;
      cancelAnimationFrame(t.raf);
      if (t.src) {
        const src = t.src, g = t.gain.gain, now = t.ctx.currentTime;
        g.setTargetAtTime(0, now, 0.15);
        setTimeout(() => { src.stop(); g.cancelScheduledValues(0); g.value = t.muted ? 0 : VOLUME; }, 700);
        t.src = null;
      }
      patch({ on: false, paused: false });
    }

    function toggleMute() {
      if (!t.ctx || !t.gain) return;
      t.muted = !t.muted;
      t.gain.gain.value = t.muted ? 0 : VOLUME;
      patch({ sound: t.muted ? "off" : "on" });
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

  return { ...ui, ...controls };
}
