/* The page has two stages. The gate: the mark, connect a wallet or open the example case, then three
   findings and the rules. The workspace: the contract prompt, the case file and the cluster game. A
   signed-in wallet, or a link to a case or a module, goes straight to the workspace.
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

  const app = useCaseApp({ onDeepLink: scrollToDemo });
  const { show } = app;
  const tour = useTour({ onStep: show, appRef });
  const { stop: stopTour } = tour;

  /* Signed in (now, or from an earlier visit's session): the gate has done its job. */
  useEffect(() => { if (app.me.wallet) setStage("work"); }, [app.me.wallet]);
  const enter = useCallback(() => {
    setStage("work");
    document.getElementById("top")?.scrollIntoView();
  }, []);

  const pickByHand = useCallback(id => { stopTour(false); show(id); }, [stopTour, show]);
  const jumpTo = useCallback(id => { pickByHand(id); scrollToDemo(); }, [pickByHand, scrollToDemo]);

  const investigate = useCallback(async mint => {
    stopTour(false);
    const res = await app.investigate(mint);
    if (res.ok) scrollToDemo();
    return res;
  }, [stopTour, app.investigate, scrollToDemo]);

  if (stage === "gate") {
    return (
      <EvidenceProvider caseId={app.caseId}>
        <main id="top" className="gate-page">
          <Gate app={app} onEnter={enter} />
          <Findings onEnter={enter} />
          <Principles />
          <Closing app={app} onEnter={enter} />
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
            <CaseApp app={app} tour={tour} appRef={appRef} onPick={pickByHand} />
          </div>
        </section>
        <SpotSection onSeeMap={() => jumpTo("holders")} />
      </main>
      <SiteFooter />
    </EvidenceProvider>
  );
}
