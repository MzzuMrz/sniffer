/* The page has two stages. The gate: what Threadline is, the contract field, the example case, cases
   analyzed recently, then three findings, the cluster game and the rules. The workspace: the contract
   prompt and the case file. A signed-in wallet, or a link to a case or a module, goes straight to the
   workspace; asking for a case from the gate goes there too, down to the case.
   The case file's state lives in useCaseApp; the tour drives it like a reader would, and any module a
   reader picks by hand takes over from the tour. */
import { useCallback, useEffect, useRef, useState } from "react";
import { MODULES } from "./contract.js";
import { useCaseApp } from "./hooks/useCaseApp.js";
import { useTour } from "./hooks/useTour.js";
import { EvidenceProvider } from "./components/Evidence.jsx";
import { Closing, Desk, Findings, Gate, Principles, SiteFooter, SiteHeader } from "./components/Landing.jsx";
import { SpotSection } from "./components/SpotGame.jsx";
import { CaseApp } from "./components/CaseApp.jsx";
import { CaseSimple } from "./components/CaseSimple.jsx";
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
  const demoRef = useRef(null);
  const appRef = useRef(null);
  const scrollToDemo = useCallback(() => demoRef.current?.scrollIntoView(), []);
  const [stage, setStage] = useState(() => (linkedToWork() ? "work" : "gate"));
  /* Where to go once the workspace is on screen: the case, or one of its modules. */
  const [arrive, setArrive] = useState(null);

  const app = useCaseApp({ onDeepLink: scrollToDemo });
  const { show } = app;
  const tour = useTour({ onStep: show, appRef });
  const { stop: stopTour } = tour;
  useEffect(() => { setTrackMode(() => (app.demo ? "demo" : "live")); }, [app.demo]);

  /* Signed in (now, or from an earlier visit's session): the gate has done its job. */
  useEffect(() => { if (app.me.wallet) setStage("work"); }, [app.me.wallet]);

  const pickByHand = useCallback(id => { stopTour(false); show(id); }, [stopTour, show]);

  /* The workspace renders, then goes where it was asked to: down to the case, a module if one was named. */
  useEffect(() => {
    if (stage !== "work" || !arrive) return;
    if (arrive.module) pickByHand(arrive.module);
    scrollToDemo();
    setArrive(null);
  }, [stage, arrive, pickByHand, scrollToDemo]);

  /** The example case, straight to it (not to the desk above it). */
  const enter = useCallback(() => {
    track("example_opened");
    setStage("work");
    setArrive({});
  }, []);

  const connect = useCallback(async () => {
    const res = await app.signIn();
    if (res.ok) enter();
  }, [app.signIn, enter]);

  const investigate = useCallback(async mint => {
    stopTour(false);
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      setStage("work");
      setArrive({});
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
          <SpotSection onSeeMap={() => { setStage("work"); setArrive({ module: "holders" }); }} />
          <Principles />
          <Closing onEnter={enter} />
        </main>
        <SiteFooter />
      </EvidenceProvider>
    );
  }

  return (
    <EvidenceProvider caseId={app.caseId}>
      <SiteHeader app={app} />
      <main id="top">
        <Desk app={app} onInvestigate={investigate} />
        <section id="demo" ref={demoRef}>
          <div className="wrap">
            <div className="sec-head">
              {app.demo && app.live ? (
                <>
                  <h2>Example: case 0142 · $GRAIN (fictional)</h2>
                  <p>An invented token, to show what a case file looks like. Nothing below is real. Paste a real contract above to analyze it.</p>
                </>
              ) : app.demo ? (
                <>
                  <h2>Case 0142 · $GRAIN</h2>
                  <p>A pump.fun launch from March 2026, investigated end to end. Click through the modules, or play the tour and let the case walk itself. Every address, amount and date below is fictional and consistent across modules.</p>
                </>
              ) : (
                <>
                  <h2>{`Case ${app.caseId}${app.title ? ` · ${app.title}` : ""}`}</h2>
                  <p>Read from Solana mainnet. Every figure carries the date it was read; what could not be read or checked is listed, never filled in.</p>
                </>
              )}
            </div>
            <CaseSimple app={app} onPick={id => { pickByHand(id); appRef.current?.scrollIntoView({ block: "start" }); }} />
            <CaseApp app={app} tour={tour} appRef={appRef} onPick={pickByHand} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </EvidenceProvider>
  );
}
