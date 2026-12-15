import { MudHead } from "./Brand.jsx";
import { LIVE } from "../contract.js";

export const PROOF_GUIDE = "proof/reproduce.html";

/** Published evidence of local runs. These files do not turn the demo into a live API. */
export function Proof() {
  return (
    <section className="quiet proof" id="proof" aria-labelledby="proof-title">
      <div className="wrap">
        <MudHead>Long Tail · recorded runs</MudHead>
        <h2 id="proof-title">See what the code reads.</h2>
        <p className="proof-lede">Solana says who launched what. CoinGecko says what happened to each market. These recordings show the existing study and market-history readers working with real, dated data.</p>
        <p className="proof-status">{LIVE
          ? "This deployment is connected to the API. These recordings are separate, dated local runs; example case 0142 remains fictional."
          : "This hosted build is an interactive fictional demo. The API is not hosted here. The recordings below were made locally; their data is historical."}</p>
        <video controls playsInline preload="none" poster="proof/walkthrough-poster.png" aria-label="Sniffer: 28-second proof reel of historical runs">
          <source src="proof/walkthrough.mp4" type="video/mp4" />
          <track kind="captions" src="proof/walkthrough.vtt" srcLang="es" label="Español" />
          <p><a href="proof/walkthrough.mp4">Download the 28-second proof reel.</a></p>
        </video>
        <p className="proof-video-note">28 seconds · Spanish text on screen · original music · <a href="proof/transcript.txt">read the transcript</a></p>
        <div className="proof-grid">
          <figure>
            <a href="proof/study.png"><img src="proof/study.png" alt="Historical study: 1 of 150 traded pump.fun tokens with qualifying volume on or after day 7, with a 95% interval of 0.1 to 3.7 percent" loading="lazy" width="1440" height="1000" /></a>
            <figcaption><b>01. A real study snapshot</b><span>3 Dec 2026, 16:27 UTC. 6,285 launches counted, 158 followed, 150 with trading. One of those 150 had qualifying volume on or after day 7: 0.7% (95% interval 0.1–3.7%). Four hours are a trial, not a launchpad-wide result.</span></figcaption>
          </figure>
          <figure>
            <a href="proof/tokens.png"><img src="proof/tokens.png" alt="The token behind the study's day-7 figure, with its market history and GeckoTerminal pool" loading="lazy" width="1440" height="1000" /></a>
            <figcaption><b>02. A figure opens its evidence</b><span>The same historical run, down to the token and its pool. Other launchpads have captured pools but no followed market outcomes in this snapshot. They are not a survival comparison yet.</span></figcaption>
          </figure>
          <figure>
            <a href="proof/markets.png"><img src="proof/markets.png" alt="Technical replay of four independent markets recorded on 2 December, rendered with Sniffer's existing mini-chart component" loading="lazy" width="1440" height="1000" /></a>
            <figcaption><b>03. Market history, reproduced offline</b><span>Real provider responses recorded on 2 Dec 2026, run through the existing readers and chart renderer. Four independent markets; no shared deployer is claimed. This is a technical replay, not a complete live case.</span></figcaption>
          </figure>
        </div>
        <div className="proof-links">
          <a href="proof/markets-replay.pdf">Market replay PDF</a>
          <a href="proof/demo-case.pdf">Fictional example PDF</a>
          <a href="proof/study.json">Snapshot and underlying tokens (JSON)</a>
          <a href={PROOF_GUIDE}>Reproduce these runs ↗</a>
        </div>
        <p className="proof-source">Market data: <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer">Powered by CoinGecko</a> · Data by Coingecko API. <a href="https://www.geckoterminal.com/" target="_blank" rel="noopener noreferrer">On-chain data provided by GeckoTerminal</a>. Launches and supply read from Solana through Helius.</p>
      </div>
    </section>
  );
}
