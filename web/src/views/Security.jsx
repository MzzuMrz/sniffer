/* 04. security, on screen: each check in one line, its mark, its name, its result and its evidence. What a
   check means and where it was read from are in the detailed PDF (step 9); the keys sheet names the marks. */
import { T } from "../components/Addr.jsx";
import { St, Evs } from "../components/ui.jsx";

export function Security({ d }) {
  return (
    <>
      <div className="checks">
        {d.checks.map(c => (
          <div className="check" key={c.name}>
            <div><St kind={c.state} /></div>
            <div>
              <h4>{c.name} <span className="res">· <T>{c.result}</T></span><Evs ids={c.ev} /></h4>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
