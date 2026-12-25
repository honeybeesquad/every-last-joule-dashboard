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
    "aeci", "banc", "cple", "cplw", "duk", "epe", "fpc", "fpl", "iid", "ldwp", "lgee", "nevp", "pnm", "sceg",
    "tec", "tva", "walc",
  ]),
  // entsoe.json.ts
  ...windAndSolar([
    "austria", "bosnia", "kosovo", "latvia", "lithuania", "montenegro", "sweden-se1", "sweden-se2",
  ]),
  "albania", "malta",
  // edf-sei.json.ts
  "corsica", "french-guiana", "guadeloupe", "martinique", "reunion",
  // gb-solar.json.ts, mexico.json.ts, philippines.json.ts, puerto-rico.json.ts, quebec.json.ts
  "gb-england-wales-solar", "gb-scotland-solar",
  ...windAndSolar(["mexico", "philippines", "puerto-rico"]),
  "quebec", "quebec-wind",
  // spanish-islands.json.ts, dominican-republic.json.ts
  "balearic-islands-solar", "dominican-republic-wind",
  // china-hydro.json.ts: the provinces without a river of the regulator's table
  ...["anhui", "fujian", "guangdong", "heilongjiang", "henan", "hunan", "jiangxi", "jilin", "liaoning", "shaanxi", "shanxi", "zhejiang"]
    .map((province) => `china-${province}-hydro`),
  "inner-mongolia-hydro", "tibet-hydro", "xinjiang-hydro",
  // india.json.ts: the states without a count of their own
  ...["andhra-pradesh", "assam", "chhattisgarh", "east", "haryana", "himachal-pradesh", "karnataka", "kerala", "madhya-pradesh",
    "odisha", "punjab", "rest", "tamil-nadu", "telangana", "uttar-pradesh", "uttarakhand"].map((state) => `india-${state}`),
  // A file of their own each.
  "argentina", "bangladesh", "bolivia", "el-salvador", "guatemala", "nicaragua", "yukon",
  // No public feed to collect.
  "israel", "jordan", "vietnam",
];

export const UNPUBLISHED_WASTE_IDS: ReadonlySet<string> = new Set([...TSO_GRID_MARKER_IDS, ...WITH_A_LOADER]);
