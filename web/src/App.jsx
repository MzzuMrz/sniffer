/* The page has two stages. The gate: what Sniffer is, the contract field, the example case, cases
   analyzed recently, then three findings, the cluster game and the rules. The stage: the case file,
   fixed to the viewport. A link to a case or a module goes straight to the stage; the example and
   asking for a case from the gate go there too. Connecting a wallet does not (it stays on the gate, on
   the contract field), nor does a session from an earlier visit: the bare address is the home. Any way
   in paints the stage on the node asked for: nothing scrolls to it.
   The case file's state lives in useCaseApp. The launch survival study (/launchpads) is a page of its own,
   with no case and no wallet. */
import { useCallback, useEffect, useState } from "react";
import { api, MODULES } from "./contract.js";
import { useCaseApp } from "./hooks/useCaseApp.js";
import { EvidenceProvider } from "./components/Evidence.jsx";
import { AddressBook, useCaseBook } from "./components/Addr.jsx";
import { CaseArchive, Findings, Gate, Principles, SiteFooter } from "./components/Landing.jsx";
import { SpotSection } from "./components/SpotGame.jsx";
import { CaseApp } from "./components/CaseApp.jsx";
import { ToyBox } from "./components/ToyBox.jsx";
import { MusicPlayer } from "./components/MusicPlayer.jsx";
import { setTrackMode, track } from "./lib/track.js";
import { NODES, TERMINAL } from "./lib/nodes.js";
import { StudyPage } from "./views/Study.jsx";
import { Proof } from "./components/Proof.jsx";

/** The launch survival study has its own address (/launchpads): a page anyone can open and share. */
export const onStudyPage = () => {
  try { return /\/launchpads\/?$/.test(location.pathname); } catch { return false; }
};

const investigationNodes = NODES.filter(node => node.kind !== "ACT");
const readable = status => status === "ready" || status === "partial";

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

  /* A new case requested from the gate stays there until the reader chooses to open it.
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

  const openExample = useCallback(id => {
    if (!app.demo) {
      const url = new URL(location.pathname, location.href);
      url.searchParams.set("case", api.DEMO_CASE);
      if (id) url.hash = id;
      location.assign(url);
      return;
    }
    setHunt(null);
    if (id) pickByHand(id);
    setStage("work");
  }, [app.demo, pickByHand]);

  const enter = useCallback(() => {
    track("example_opened");
    openExample();
  }, [openExample]);

  const investigate = useCallback(async mint => {
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      setStage("work");
    }
    return res;
  }, [app.investigate]);

  /** Archived cases open directly. New analyses offer a case link as soon as they are accepted. */
  const investigateFromGate = useCallback(async mint => {
    const res = await app.investigate(mint);
    if (res.ok) {
      track("case_requested");
      if (MODULES.every(m => TERMINAL.includes(res.data.modules[m.id]))) setStage("work");
      else setHunt({ caseId: res.data.case_id, mint: res.data.mint });
    }
    return res;
  }, [app.investigate]);

  /** Start on the best available investigation section. The tools can be ready before any results. */
  const { statuses } = app;
  const finished = MODULES.every(m => TERMINAL.includes(statuses[m.id]));
  const firstResult = investigationNodes.find(m => readable(statuses[m.id]))?.id;
  const finishHunt = useCallback(() => {
    setHunt(null);
    show(firstResult ?? "summary", { history: "replace" });
    setStage("work");
  }, [firstResult, show]);

  const queue = app.build?.caseId === hunt?.caseId ? app.build?.queue : null;
  const waiting = queue?.state === "waiting";
  let message = app.demo ? "Preparing the example from fictional data." : "Analyzing onchain data. Results will appear in the case as they become available.";
  let phase = "reading";
  if (waiting) {
    phase = "queued";
    message = queue.position ? `Waiting to start · #${queue.position} in line.` : "Waiting for an analysis slot.";
  } else if (readable(statuses.summary)) {
    phase = "ready";
    message = statuses.summary === "partial" ? "The summary is ready, with gaps listed in the case." : "The summary is ready.";
  } else if (finished) {
    phase = "ended";
    message = firstResult
      ? "Some sections are available. The summary couldn’t be prepared."
      : "The analysis ended without results. Open the case for details.";
  } else if (firstResult) {
    phase = "results";
    message = "Some results are ready. The rest of the analysis is still running.";
  }

  const huntLine = hunt?.caseId === app.caseId ? {
    mint: hunt.mint,
    message,
    phase,
    /* How much of the case ended, for the trail: it moves with the work, not only with the three states. */
    done: MODULES.filter(m => TERMINAL.includes(statuses[m.id])).length / MODULES.length
  } : null;

  const book = useCaseBook(app);

  /* The music plays over both stages: it is outside them, so moving from the gate to the case keeps it. */
  const music = <MusicPlayer key="music" corner={stage === "gate" ? "gate" : "stage"} />;

  if (stage === "gate") {
    return (
      <>
        <EvidenceProvider caseId={app.caseId} buildId={app.buildId}>
          <main id="top" className="gate-page">
            <Gate app={app} onInvestigate={investigateFromGate} onEnter={enter} hunt={huntLine} onOpenNow={finishHunt} />
            <CaseArchive />
            <Proof />
            <Findings onEnter={enter} />
            {/* The best interactive demo for someone who does not know the product yet: here, before any case. */}
            <SpotSection onSeeMap={() => openExample("holders")} />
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
