/* 05. deployer, on screen: who it is and what it does across launches. The launches one by one, the
   pattern's criterion, where the attributions come from and the documented connections are in the
   detailed PDF (step 9). */
import { T } from "../components/Addr.jsx";
import { St, KV } from "../components/ui.jsx";

export function Deployer({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Deployer <span className="muted addr"><T>{d.address}</T></span></h3></div>
      <div className="grid2">
        <div className="panel"><span className="label">Profile</span><KV rows={d.profile} /></div>
        <div className="panel">
          <span className="label">Pattern across launches</span>
          <p><T>{d.pattern.text}</T></p>
          <div style={{ marginTop: "14px" }}><St kind={d.pattern.level} /></div>
        </div>
      </div>
    </>
  );
}
