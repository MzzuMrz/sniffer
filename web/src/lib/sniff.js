/* The sound of sniffing, made in the browser (no file): a few short bursts of filtered noise, each one
   an inhale through the nose (the band rises, the level swells and drops). The beats are the same ones the
   logo's light flares on (styles.css, "sniff-beats"): [start, length] in seconds. */
export const SNIFF_BEATS = [[0, 0.3], [0.45, 0.28], [0.9, 0.3], [1.5, 0.28], [1.95, 0.3], [2.5, 0.35]];
export const SNIFF_SECONDS = 3;

let ctx = null;
/** The one shared audio context, made on first use; null where there is no Web Audio. */
function audio() {
  if (ctx) return ctx;
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctx) return null;
  try { ctx = new Ctx(); } catch { ctx = null; }
  return ctx;
}

/** A second of white noise, kept. */
let noise = null;
function noiseBuffer(c) {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

/**
 * Starts the sniffing; the returned function stops it early, with a short fade.
 * Where the browser has not let the page make sound yet (no click so far), it stays silent: the light is
 * the same either way.
 */
export function startSniff() {
  const c = audio();
  if (!c) return () => {};
  if (c.state === "suspended") c.resume().catch(() => {});
  const t0 = c.currentTime + 0.02;
  const master = c.createGain();
  master.gain.value = 0.9;
  master.connect(c.destination);
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const band = c.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.3;
  const high = c.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 900;
  const level = c.createGain();
  level.gain.value = 0;
  src.connect(band); band.connect(high); high.connect(level); level.connect(master);
  for (const [at, len] of SNIFF_BEATS) {
    const t = t0 + at;
    /* the inhale: the band climbs, the level swells fast and drops */
    band.frequency.setValueAtTime(1500, t);
    band.frequency.exponentialRampToValueAtTime(4200, t + len);
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(0.16, t + len * 0.35);
    level.gain.exponentialRampToValueAtTime(0.0008, t + len);
    level.gain.setValueAtTime(0, t + len + 0.001);
  }
  src.start(t0);
  src.stop(t0 + SNIFF_SECONDS);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const now = c.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.12);
    try { src.stop(now + 0.15); } catch { /* already stopped */ }
  };
}
