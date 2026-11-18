/* The page has two stages. The gate: what Sniffer is, the contract field, the example case, cases
   analyzed recently, then three findings, the cluster game and the rules. The stage: the case file,
   fixed to the viewport. A signed-in wallet, or a link to a case or a module, goes straight to the
   stage; asking for a case from the gate goes there too. Any way in paints the stage on the node asked
   for: nothing scrolls to it.
   The case file's state lives in useCaseApp; the tour drives it like a reader would, and any node a
   reader picks by hand takes over from the tour. */
import { useCallback, useEffect, useRef, useState } from "react";
import { MODULES } from "./contract.js";
import { useCaseApp } from "./hooks/useCaseApp.js";
import { useTour } from "./hooks/useTour.js";
import { EvidenceProvider } from "./components/Evidence.jsx";
import { AddressBook, useCaseBook } from "./components/Addr.jsx";
import { Findings, Gate, Principles, SiteFooter } from "./components/Landing.jsx";
import { SpotSection } from "./components/SpotGame.jsx";
import { CaseApp } from "./components/CaseApp.jsx";
import { ToyBox } from "./components/ToyBox.jsx";
import { setTrackMode, track } from "./lib/track.js";
import { prefersReducedMotion } from "./lib/env.js";

/** A module that has finished, well or not. */
const TERMINAL = ["ready", "partial", "failed"];
/** The gate's loader plays at least its escape and a few steps of the search (none with less motion). */
const HUNT_MIN_MS = 2600;

/** A link that names a case (?case=…) or a module (#holders) skips the gate. */
function linkedToWork() {
  try {
    return new URLSearchParams(location.search).has("case") || MODULES.some(m => m.id === location.hash.slice(1));
  } catch {
    return false;
  }
}

export default function App() {
  const [stage, setStage] = useState(() => (linkedToWork() ? "work" : "gate"));

  const app = useCaseApp({ inStage: stage === "work" });
  const { show } = app;
  /* The tour walks: each step replaces the URL's node instead of adding to the history. */
  const step = useCallback(id => show(id, { history: "replace" }), [show]);
  const tour = useTour({ onStep: step });
  const { stop: stopTour } = tour;
  useEffect(() => { setTrackMode(() => (app.demo ? "demo" : "live")); }, [app.demo]);

  /* A case asked for from the gate is read with the gate on screen, as its loader (the cat hunts): `hunt`
     names it and when it was asked for. `asking` covers the wallet step in between: signing in for a new
     token must not skip the loader. */
  const [hunt, setHunt] = useState(null);
  const asking = useRef(false);

  /* Signed in (now, or from an earlier visit's session): the gate has done its job, unless it is asking. */
  useEffect(() => { if (app.me.wallet && !asking.current && !hunt) setStage("work"); }, [app.me.wallet, hunt]);

  const pickByHand = useCallback((id, how = "push") => { stopTour(); show(id, { history: how }); }, [stopTour, show]);

  /** The example case, on the node it opens on. */
  const enter = useCallback(() => {
    track("example_opened");
    setStage("work");
  }, []);

  const connect = useCallback(async () => {
    const res = await app.signIn();
    if (res.ok) enter();
  }, [app.signIn, enter]);

  const investigate = useCallback(async mint => {
    stopTour();
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      setStage("work");
    }
    return res;
  }, [stopTour, app.investigate]);

  /** The gate's ask: the same request, then the loader instead of the stage. */
  const investigateFromGate = useCallback(async mint => {
    stopTour();
    asking.current = true;
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      setHunt({ caseId: res.data.case_id, mint: res.data.mint, since: Date.now() });
    } else if (res.error?.code !== "unauthenticated") {
      asking.current = false;
    }
    return res;
  }, [stopTour, app.investigate]);

  /** The loader ends: the stage, on the summary when it can be read. */
  const { statuses } = app;
  const finishHunt = useCallback(() => {
    asking.current = false;
    setHunt(null);
    if (statuses.summary === "ready" || statuses.summary === "partial") show("summary", { history: "replace" });
    setStage("work");
  }, [statuses.summary, show]);

  /* The summary has finished (and the escape has played): the case opens. */
  const summaryDone = Boolean(hunt) && app.caseId === hunt.caseId && TERMINAL.includes(statuses.summary);
  useEffect(() => {
    if (!summaryDone) return undefined;
    const wait = prefersReducedMotion() ? 0 : Math.max(0, hunt.since + HUNT_MIN_MS - Date.now());
    const timer = setTimeout(finishHunt, wait);
    return () => clearTimeout(timer);
  }, [summaryDone, hunt, finishHunt]);

  const huntLine = hunt ? {
    label: app.token?.symbol || (hunt.mint && hunt.mint.length > 12 ? `${hunt.mint.slice(0, 4)}…${hunt.mint.slice(-4)}` : hunt.mint),
    done: MODULES.filter(m => TERMINAL.includes(statuses[m.id])).length,
    total: MODULES.length
  } : null;

  const book = useCaseBook(app);

  if (stage === "gate") {
    return (
      <EvidenceProvider caseId={app.caseId}>
        <main id="top" className="gate-page">
          <Gate app={app} onInvestigate={investigateFromGate} onEnter={enter} onConnect={connect} hunt={huntLine} onOpenNow={finishHunt} />
          <Findings onEnter={enter} />
          {/* The best interactive demo for someone who does not know the product yet: here, before any case. */}
          <SpotSection onSeeMap={() => { setStage("work"); pickByHand("holders"); }} />
          <Principles />
          <SiteFooter />
        </main>
      </EvidenceProvider>
    );
  }

  return (
    <AddressBook.Provider value={book}>
      <EvidenceProvider caseId={app.caseId}>
        <CaseApp app={app} tour={tour} onPick={pickByHand} onInvestigate={investigate} />
        {/* An easter egg: a toy box at the bottom left; drag a toy onto the page and the cat comes to play. */}
        <ToyBox />
      </EvidenceProvider>
    </AddressBook.Provider>
  );
}
