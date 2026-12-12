/* Local capture sheet. Never imported by the app or included in the production build. */
import React from "react";
import { createRoot } from "react-dom/client";
import { Spark } from "../../web/src/components/Spark.jsx";
import { PdfDoc } from "../../web/src/lib/pdf.js";
import { drawLaunchSpark } from "../../web/src/lib/report.js";
import { sparkLabel, usdShort } from "../../web/src/lib/survival.js";
import "../../web/src/styles.css";

const replay = await fetch("/proof/markets.json").then(r => r.json());
const dollars = amount => Number(amount).toLocaleString("en-US", { style: "currency", currency: "USD" });

function Markets() {
  return <main className="replay-sheet">
    <p className="replay-eyebrow">sniffer / technical replay / recorded 02 dec 2026</p>
    <h1>What happened to each market?</h1>
    <p className="replay-intro">Four independent markets. The existing readers calculate their histories from recorded provider responses; the same mini-chart component draws them here and in Deployer research.</p>
    <p className="replay-limit">No shared deployer is claimed. This is a renderer demonstration, not a complete case or a live reading.</p>
    <div className="replay-markets">
      {replay.markets.map(m => <article key={m.mint}>
        <div className="replay-row"><h2>{m.symbol}</h2><span className="dim">created {m.created_at.slice(0, 10)}</span></div>
        <div className="replay-row"><span>peak <b>{usdShort(m.peak?.value)}</b> <span className="dim">· {m.peak?.at.slice(0, 10)}</span></span><Spark chart={m.chart} height={44} /></div>
        <p className="dim">{m.active_days} active {m.active_days === 1 ? "day" : "days"} · last active {m.last_active_at?.slice(0, 10) ?? "not read"}</p>
        <p className="replay-mint">{m.mint}</p>
        <a href={m.chart.pool_url}>pool on GeckoTerminal ↗</a>
      </article>)}
    </div>
    <p className="replay-foot">A day counts when volume reaches 1% of that market&apos;s busiest day. Columns show the first 30 days, relative to the peak. Later activity can fall outside the chart.</p>
    <p className="replay-foot">Data by Coingecko API · supply read from Solana through Helius. Recording date: 2 Dec 2026. Fixed replay clock: 18:00 UTC, not an original response timestamp. Eight recorded requests, zero provider calls.</p>
  </main>;
}

createRoot(document.getElementById("root")).render(<Markets />);

/* A neutral sheet made with the product's PDF writer and exact spark renderer. No invented case. */
window.makeProofPdf = () => {
  const doc = new PdfDoc({
    title: "Sniffer - historical market replay", author: "Sniffer", creator: "Sniffer offline proof tooling",
    producer: "Sniffer report renderer", subject: "Four independent historical markets; technical replay, not a case file.",
    keywords: ["Sniffer", "CoinGecko", "historical replay"], top: 52, bottom: 44,
  });
  doc.text("sniffer / historical market replay", { size: 17, bold: true, gap: 8 });
  doc.text("TECHNICAL REPLAY - responses recorded 2 Dec 2026", { size: 10, bold: true, gap: 8 });
  doc.text("Four independent markets. No shared creator or deployer history is asserted. This sheet uses the existing market readers, PDF writer and case report chart renderer. It is not a complete case or a live reading.", { size: 9, gap: 10 });
  for (const m of replay.markets) {
    doc.need(120);
    doc.text(`${m.symbol} / created ${m.created_at.slice(0, 10)}`, { size: 11, bold: true, gap: 4 });
    doc.text(`Mint ${m.mint}`, { size: 8, gap: 3 });
    doc.text(`Peak ${dollars(m.peak.value)} on ${m.peak.at.slice(0, 10)}; last active ${m.last_active_at?.slice(0, 10) ?? "not read"}; ${m.active_days} active day(s).`, { size: 9, gap: 3 });
    drawLaunchSpark(doc, m.chart);
    doc.text(m.chart.pool_url ?? "Pool not read", { size: 8, gap: 6 });
    doc.space(4);
  }
  doc.text("Data by Coingecko API. Powered by CoinGecko (coingecko.com).", { size: 10, gap: 4 });
  doc.text("On-chain data provided by GeckoTerminal (geckoterminal.com). Supply read from Solana through Helius. A day counts at 1% of the busiest day's volume. The chart covers the first 30 days; later activity may lie outside it.", { size: 8, gap: 6 });
  doc.text("Recording identifies 2 Dec only. The fixed replay clock (18:00 UTC) matches the existing tests; it is not an original response timestamp. Eight responses replayed; zero provider calls. Input and derived values: markets.json; reproduction: reproduce.html.", { size: 8 });
  return Array.from(doc.build((page, i, count) => {
    doc.textAt(doc.margin, 24, `Sniffer / technical replay / 2 Dec 2026 / page ${i + 1} of ${count}`, { size: 8 }, page);
  }));
};
window.proofChartLabels = replay.markets.map(m => sparkLabel(m.chart));
