/* The page has two stages. The gate: what Sniffer is, the contract field, the example case, cases
   analyzed recently, then three findings, the cluster game and the rules. The stage: the case file,
   fixed to the viewport. A link to a case or a module goes straight to the stage; the example and
   asking for a case from the gate go there too. Connecting a wallet does not (it stays on the gate, on
   the contract field), nor does a session from an earlier visit: the bare address is the home. Any way
   in paints the stage on the node asked for: nothing scrolls to it.
   The case file's state lives in useCaseApp. The launch survival study (/launchpads) is a page of its own,
   with no case and no wallet. */
import { useCallback, useEffect, useState } from "react";
import { MODULES } from "./contract.js";
import { useCaseApp } from "./hooks/useCaseApp.js";
import { EvidenceProvider } from "./components/Evidence.jsx";
import { AddressBook, useCaseBook } from "./components/Addr.jsx";
import { Findings, Gate, Principles, SiteFooter } from "./components/Landing.jsx";
import { SpotSection } from "./components/SpotGame.jsx";
import { CaseApp } from "./components/CaseApp.jsx";
import { ToyBox } from "./components/ToyBox.jsx";
import { MusicPlayer } from "./components/MusicPlayer.jsx";
import { setTrackMode, track } from "./lib/track.js";
import { prefersReducedMotion } from "./lib/env.js";
import { StudyPage } from "./views/Study.jsx";
import { Proof } from "./components/Proof.jsx";

/** The launch survival study has its own address (/launchpads): a page anyone can open and share. */
export const onStudyPage = () => {
  try { return /\/launchpads\/?$/.test(location.pathname); } catch { return false; }
};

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
  return onStudyPage() ? <StudyPage /> : <CaseSite />;
}

function CaseSite() {
  const [stage, setStage] = useState(() => (linkedToWork() ? "work" : "gate"));

  const app = useCaseApp({ inStage: stage === "work" });
  const { show } = app;
  useEffect(() => { setTrackMode(() => (app.demo ? "demo" : "live")); }, [app.demo]);

  /* A case asked for from the gate is read with the gate on screen, as its loader (the cat hunts): `hunt`
     names it and when it was asked for.
     A session from an earlier visit does not skip the gate: the bare address is the home, always. The stage
     opens from a link to a case, from the example, or from asking for a case. */
  const [hunt, setHunt] = useState(null);

  /* The name goes home: a bare address, on the gate. A history entry, so back returns to the case. */
  const goHome = useCallback(() => {
    history.pushState(null, "", location.pathname);
    setStage("gate");
    window.scrollTo(0, 0);
  }, []);
  /* Back and forward between the home and a case: the stage follows the address. */
  useEffect(() => {
    const onPop = () => setStage(linkedToWork() ? "work" : "gate");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const pickByHand = useCallback((id, how = "push") => { show(id, { history: how }); }, [show]);

  /** The example case, on the node it opens on. */
  const enter = useCallback(() => {
    track("example_opened");
    setStage("work");
  }, []);

  /* Connecting from the gate stays on the gate: the wallet is there to ask for a new token, so the
     next step is the contract field (Landing.jsx focuses it), not the example case. */
  const connect = useCallback(() => app.signIn(), [app.signIn]);

  const investigate = useCallback(async mint => {
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      setStage("work");
    }
    return res;
  }, [app.investigate]);

  /** The gate's ask: the same request, then the loader instead of the stage. */
  const investigateFromGate = useCallback(async mint => {
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      setHunt({ caseId: res.data.case_id, mint: res.data.mint, since: Date.now() });
    }
    return res;
  }, [app.investigate]);

  /** The loader ends: the stage, on the summary when it can be read. */
  const { statuses } = app;
  const finishHunt = useCallback(() => {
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

  /* The music plays over both stages: it is outside them, so moving from the gate to the case keeps it. */
  const music = <MusicPlayer key="music" corner={stage === "gate" ? "gate" : "stage"} />;

  if (stage === "gate") {
    return (
      <>
        <EvidenceProvider caseId={app.caseId} buildId={app.buildId}>
          <main id="top" className="gate-page">
            <Gate app={app} onInvestigate={investigateFromGate} onEnter={enter} onConnect={connect} hunt={huntLine} onOpenNow={finishHunt} />
            <Proof />
            <Findings onEnter={enter} />
            {/* The best interactive demo for someone who does not know the product yet: here, before any case. */}
            <SpotSection onSeeMap={() => { setStage("work"); pickByHand("holders"); }} />
            <Principles />
            <SiteFooter />
          </main>
        </EvidenceProvider>
        {music}
      </>
    );
  }

  return (
    <>
      <AddressBook.Provider value={book}>
        <EvidenceProvider caseId={app.caseId} buildId={app.buildId}>
          <CaseApp app={app} onPick={pickByHand} onInvestigate={investigate} onHome={goHome} />
          {/* An easter egg: a toy box at the bottom right; drag a toy onto the page and the cat comes to play. */}
          <ToyBox />
        </EvidenceProvider>
      </AddressBook.Provider>
      {music}
    </>
  );
}
