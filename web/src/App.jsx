/* The page: landing, the cluster game, the case file and the principles. The case file's state lives in
   useCaseApp; the tour drives it like a reader would, and any module a reader picks by hand takes over
   from the tour. */
import { useCallback, useRef } from "react";
import { useCaseApp } from "./hooks/useCaseApp.js";
import { useTour } from "./hooks/useTour.js";
import { EvidenceProvider } from "./components/Evidence.jsx";
import { Hero, ModulesSection, Principles, SiteFooter, SiteHeader, Strip } from "./components/Landing.jsx";
import { SpotSection } from "./components/SpotGame.jsx";
import { CaseApp } from "./components/CaseApp.jsx";

export default function App() {
  const demoRef = useRef(null);
  const appRef = useRef(null);
  const scrollToDemo = useCallback(() => demoRef.current?.scrollIntoView(), []);

  const app = useCaseApp({ onDeepLink: scrollToDemo });
  const { show } = app;
  const tour = useTour({ onStep: show, appRef });
  const { stop: stopTour } = tour;

  const pickByHand = useCallback(id => { stopTour(false); show(id); }, [stopTour, show]);
  const jumpTo = useCallback(id => { pickByHand(id); scrollToDemo(); }, [pickByHand, scrollToDemo]);

  const investigate = useCallback(async mint => {
    stopTour(false);
    const res = await app.investigate(mint);
    if (res.ok) scrollToDemo();
    return res;
  }, [stopTour, app.investigate, scrollToDemo]);

  return (
    <EvidenceProvider caseId={app.caseId}>
      <SiteHeader app={app} />
      <main id="top">
        <Hero onInvestigate={investigate} wallet={{ canSignIn: app.canSignIn, signIn: app.signIn }} />
        <Strip />
        <ModulesSection onPick={jumpTo} />
        <SpotSection onSeeMap={() => jumpTo("holders")} />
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
        <Principles />
      </main>
      <SiteFooter />
    </EvidenceProvider>
  );
}
