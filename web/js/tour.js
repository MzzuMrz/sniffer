/* ---------------------------------------------------------------- guided tour
   Walks the nine modules on a 128 BPM loop made from the promo's sound kit: four bars (7.5 s) per module.
   The clock is the audio clock when sound is on, so module changes stay on the downbeat. */
const TOUR_STEP = 7.5, TOUR_LOOP = 15, TOUR_AUDIO = "audio/tour_loop.mp3";
const TOUR_CAPS = ["Read the token.", "Map the holders.", "Check the authorities.", "Trace the deployer.", "Follow the money.",
  "Read the history.", "Separate fact from suspicion.", "Watch what changes.", "Save the case."];
const tour = { on: false, paused: false, muted: false, acc: 0, t0: 0, step: -1, raf: 0, ctx: null, gain: null, src: null, buf: null };
const tourEl = document.getElementById("tour");
const appEl = document.getElementById("app");
document.getElementById("tour-prog").innerHTML = MODULES.map(() => "<i><b></b></i>").join("");

const clockNow = () => (tour.ctx ? tour.ctx.currentTime : performance.now() / 1000);
const tourElapsed = () => tour.acc + (tour.on && !tour.paused ? clockNow() - tour.t0 : 0);

function startLoop() {
  if (!tour.ctx || !tour.buf || tour.src) return;
  const src = tour.ctx.createBufferSource();
  src.buffer = tour.buf; src.loop = true; src.loopStart = 0; src.loopEnd = TOUR_LOOP;
  src.connect(tour.gain);
  src.start(0, tourElapsed() % TOUR_LOOP);
  tour.src = src;
}

function loadSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    tour.ctx = new Ctx();
    tour.gain = tour.ctx.createGain();
    tour.gain.gain.value = tour.muted ? 0 : 0.9;
    tour.gain.connect(tour.ctx.destination);
  } catch (err) { tour.ctx = null; setMuteLabel("Sound: unavailable"); return; }
  fetch(TOUR_AUDIO).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(data => tour.ctx.decodeAudioData(data))
    .then(buf => { tour.buf = buf; if (tour.on) startLoop(); })
    .catch(() => setMuteLabel("Sound: unavailable"));
}

function setMuteLabel(text) { document.getElementById("tour-mute").textContent = text; }

function tourFrame() {
  const t = tourElapsed();
  const step = Math.floor(t / TOUR_STEP);
  if (step >= MODULES.length) { stopTour(true); return; }
  if (step !== tour.step) {
    tour.step = step;
    show(MODULES[step].id);
    document.getElementById("tour-n").textContent = `0${step + 1} / 09`;
    document.getElementById("tour-title").textContent = TOUR_CAPS[step];
    document.getElementById("tour-sub").textContent = MODULES[step].answers;
  }
  document.querySelectorAll("#tour-prog i b").forEach((b, i) => {
    const k = i < step ? 1 : i > step ? 0 : (t - step * TOUR_STEP) / TOUR_STEP;
    b.style.transform = `scaleX(${k})`;
  });
  tour.raf = requestAnimationFrame(tourFrame);
}

function playTour() {
  if (!tour.ctx) loadSound();
  if (tour.ctx && tour.ctx.state === "suspended") tour.ctx.resume();
  Object.assign(tour, { on: true, paused: false, acc: 0, step: -1, t0: clockNow() });
  tourEl.hidden = false;
  appEl.classList.add("touring"); appEl.classList.remove("paused");
  document.getElementById("tour-pause").textContent = "Pause";
  document.getElementById("tour-btn").textContent = "[>] Restart tour";
  startLoop();
  cancelAnimationFrame(tour.raf);
  tourFrame();
  appEl.scrollIntoView({ block: "start" });
}

function pauseTour() {
  if (!tour.on) return;
  if (tour.paused) {
    tour.paused = false; tour.t0 = clockNow();
    if (tour.ctx) tour.ctx.resume();
    tourFrame();
  } else {
    tour.acc = tourElapsed(); tour.paused = true;
    if (tour.ctx) tour.ctx.suspend();
    cancelAnimationFrame(tour.raf);
  }
  appEl.classList.toggle("paused", tour.paused);
  document.getElementById("tour-pause").textContent = tour.paused ? "Resume" : "Pause";
}

function stopTour(finished) {
  if (!tour.on) return;
  tour.on = false;
  cancelAnimationFrame(tour.raf);
  if (tour.src) {
    const src = tour.src, g = tour.gain.gain, now = tour.ctx.currentTime;
    g.setTargetAtTime(0, now, 0.15);
    setTimeout(() => { src.stop(); g.cancelScheduledValues(0); g.value = tour.muted ? 0 : 0.9; }, 700);
    tour.src = null;
  }
  appEl.classList.remove("touring", "paused");
  tourEl.hidden = true;
  document.getElementById("tour-btn").textContent = finished ? "[>] Replay tour" : "[>] Play tour";
}

document.getElementById("tour-btn").addEventListener("click", playTour);
document.getElementById("tour-pause").addEventListener("click", pauseTour);
document.getElementById("tour-stop").addEventListener("click", () => stopTour(false));
document.getElementById("tour-mute").addEventListener("click", () => {
  if (!tour.ctx || !tour.gain) return;
  tour.muted = !tour.muted;
  tour.gain.gain.value = tour.muted ? 0 : 0.9;
  setMuteLabel(tour.muted ? "Sound: off" : "Sound: on");
});
/* picking a module by hand takes over from the tour */
nav.addEventListener("click", () => stopTour(false), true);
nav.addEventListener("keydown", e => { if (e.key.startsWith("Arrow")) stopTour(false); }, true);
document.getElementById("module-table").addEventListener("click", () => stopTour(false), true);
document.getElementById("ca-form").addEventListener("submit", () => stopTour(false), true);

