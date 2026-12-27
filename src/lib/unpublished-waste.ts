/**
 * Every region without a waste figure: the ones whose loader serves
 * `wasteStatus: "unpublished"`.
 *
 * `/regions` and `/region/<id>` are built from the code alone and cannot read
 * the data files, so they take it from here. A page that has the data reads
 * `wasteStatus` itself. tests/unpublished-waste.test.ts compares this list with
 * what the loaders serve.
 *
 * Data only, like tso-grid-markers.ts, because the page loaders run under plain
 * Node.
 */
import { TSO_GRID_MARKER_IDS } from "./tso-grid-markers.ts";

const windAndSolar = (areas: readonly string[]) => areas.flatMap((area) => [`${area}-wind`, `${area}-solar`]);

/** The rows that are not grid markers. Most of their loaders collect the grid's output. */
const WITH_A_LOADER: readonly string[] = [
  // eia-vre-bas.json.ts
  ...windAndSolar([
    "aeci", "azps", "banc", "bpa", "cple", "cplw", "duk", "epe", "fpc", "fpl", "iid", "ipco", "ldwp", "lgee",
    "nevp", "pace", "pacw", "pjm", "pnm", "psco", "sceg", "soco", "srp", "tec", "tepc", "tva", "walc",
    "nwmt", "gridforce", "psei", "ava", "bhba",
  ]),
  "avrn", "sc-solar", "fmpp-solar", "tal-solar", "jea-solar",
  // entsoe.json.ts
  ...windAndSolar([
    "bosnia", "bulgaria", "czech-republic", "estonia", "kosovo", "latvia", "lithuania", "luxembourg", "moldova",
    "montenegro", "slovakia", "slovenia",
  ]),
  "albania", "hungary-wind", "malta", "north-macedonia-wind", "serbia-wind",
  "sweden-se1-solar", "sweden-se2-solar", "sweden-south-solar",
  // norway.json.ts
  "norway-no1-hydro", "norway-no2-hydro", "norway-no3-hydro", "norway-no4-hydro", "norway-no5",
  // denmark-output.json.ts, ontario-output.json.ts, turkey-output.json.ts, wa-swis-output.json.ts
  ...windAndSolar(["denmark-east", "denmark-west", "ontario", "turkey", "wa-swis"]),
  // edf-sei.json.ts
  "corsica", "french-guiana", "guadeloupe", "martinique", "reunion",
  // gb-solar.json.ts, mexico.json.ts, philippines.json.ts, puerto-rico.json.ts, quebec.json.ts
  "gb-england-wales-solar", "gb-scotland-solar",
  ...windAndSolar(["mexico", "philippines", "puerto-rico"]),
  "quebec", "quebec-wind",
  // new-zealand-output.json.ts, malaysia-output.json.ts
  ...windAndSolar(["new-zealand"]), "new-zealand-geo", "malaysia",
  // peru-output.json.ts
  "peru-hydro", ...windAndSolar(["peru"]),
  "solar-sunny", "solar-san-martin", "solar-rubi", "solar-clemesi", "solar-intipampa", "solar-matarani", "solar-majes",
  "wind-punta-lomitas", "wind-wayra", "wind-san-juan", "wind-tres-hermanas", "wind-cupisnique",
  // dominican-republic.json.ts
  "dominican-republic-wind",
  // china-hydro.json.ts: the provinces without a river of the regulator's table
  ...["anhui", "fujian", "guangdong", "heilongjiang", "henan", "hunan", "jiangxi", "jilin", "liaoning", "shaanxi", "shanxi", "zhejiang"]
    .map((province) => `china-${province}-hydro`),
  "inner-mongolia-hydro", "tibet-hydro", "xinjiang-hydro",
  // india.json.ts: the states without a count of their own
  ...["andhra-pradesh", "assam", "chhattisgarh", "east", "haryana", "himachal-pradesh", "karnataka", "kerala", "madhya-pradesh",
    "odisha", "punjab", "rest", "tamil-nadu", "telangana", "uttar-pradesh", "uttarakhand"].map((state) => `india-${state}`),
  // A file of their own each.
  "bangladesh", "bolivia", "el-salvador", "guatemala", "nicaragua", "yukon",
  // No public feed to collect.
  "israel", "jordan", "vietnam",
];

export const UNPUBLISHED_WASTE_IDS: ReadonlySet<string> = new Set([...TSO_GRID_MARKER_IDS, ...WITH_A_LOADER]);
