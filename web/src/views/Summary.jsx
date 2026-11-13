import { GapList } from "../components/ui.jsx";
import { SummaryBlocks } from "./common.jsx";

export function Summary({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Research summary</h3></div>
      <p className="mod-sub">What the modules add up to, sorted by how well each point is supported. No score and no recommendation.</p>
      <SummaryBlocks blocks={d.blocks} withWhy />
      <div className="panel" style={{ marginTop: "22px" }}><span className="label">Still to check</span><GapList items={d.gaps} /></div>
      <p className="note">{d.note}</p>
    </>
  );
}
