/* The page has two stages. The gate: what Threadline is, the contract field, the example case, cases
   analyzed recently, then three findings, the cluster game and the rules. The stage: the case file,
   fixed to the viewport. A signed-in wallet, or a link to a case or a module, goes straight to the
   stage; asking for a case from the gate goes there too. Any way in paints the stage on the node asked
   for: nothing scrolls to it.
   The case file's state lives in useCaseApp; the tour drives it like a reader would, and any node a
   reader picks by hand takes over from the tour. */
import { useCallback, useEffect, useState } from "react";
import { MODULES } from "./contract.js";
import { useCaseApp } from "./hooks/useCaseApp.js";
import { useTour } from "./hooks/useTour.js";
import { EvidenceProvider } from "./components/Evidence.jsx";
import { Closing, Findings, Gate, Principles, SiteFooter } from "./components/Landing.jsx";
import { SpotSection } from "./components/SpotGame.jsx";
import { CaseApp } from "./components/CaseApp.jsx";
import { setTrackMode, track } from "./lib/track.js";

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

  /* Signed in (now, or from an earlier visit's session): the gate has done its job. */
  useEffect(() => { if (app.me.wallet) setStage("work"); }, [app.me.wallet]);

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

  if (stage === "gate") {
    return (
      <EvidenceProvider caseId={app.caseId}>
        <main id="top" className="gate-page">
          <Gate app={app} onInvestigate={investigate} onEnter={enter} onConnect={connect} />
          <Findings onEnter={enter} />
          {/* The best interactive demo for someone who does not know the product yet: here, before any case. */}
          <SpotSection onSeeMap={() => { setStage("work"); pickByHand("holders"); }} />
          <Principles />
          <Closing onEnter={enter} />
        </main>
        <SiteFooter />
      </EvidenceProvider>
    );
  }

  return (
    <EvidenceProvider caseId={app.caseId}>
      <CaseApp app={app} tour={tour} onPick={pickByHand} onInvestigate={investigate} />
    </EvidenceProvider>
  );
}
