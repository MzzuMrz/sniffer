/* One view per module id. Each renders the payload GET /cases/{id}/modules/{m} returns (d); holders,
   watchlists and cases also take state served by their own endpoints (ctx) and the app's actions (app). */
import { Overview } from "./Overview.jsx";
import { Holders } from "./Holders.jsx";
import { Security } from "./Security.jsx";
import { Deployer } from "./Deployer.jsx";
import { Funding } from "./Funding.jsx";
import { Social } from "./Social.jsx";
import { Summary } from "./Summary.jsx";
import { Watchlists } from "./Watchlists.jsx";
import { Cases } from "./Cases.jsx";

export const VIEWS = {
  overview: Overview,
  holders: Holders,
  security: Security,
  deployer: Deployer,
  funding: Funding,
  social: Social,
  summary: Summary,
  watchlists: Watchlists,
  cases: Cases
};

export { BuildingView, OpenGaps, ReadAtFooter, PartialBanner } from "./common.jsx";
