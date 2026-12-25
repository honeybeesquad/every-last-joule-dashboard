import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCyprusRegion, loadCyprus, parseCutDays, reportUrls } from "../../src/data/cyprus.json.js";
import { pdfToText } from "../../src/lib/pdf-text.js";

vi.mock("../../src/lib/pdf-text.js", () => ({ pdfToText: vi.fn() }));

const NOW = new Date("2026-12-25T01:30:00Z");

/** Two days of EAC's November 2026 report. The second has no Group 2. */
const NOVEMBER = `
Ημερομηνία Περικοπής: 12/11/2026
Ώρα Έναρξης Περικοπής (Ομάδας 1, χωρίς προτεραιότητα)  8:45  Ώρα Έναρξης Περικοπής (Ομάδας 2, Προτεραιότητα)  10:45
Ώρα Λήξης Περικοπής (Ομάδας 1, χωρίς προτεραιότητα)  13:45  Ώρα Λήξης Περικοπής (Ομάδας 2, Προτεραιότητα)  13:30
Λόγος Περικοπής:
Συνολική Εκτιμώμενη Ενέργεια της ημέρας: 1338.9 MWh  Συνολική Εκτιμώμενη Ενέργεια των Φ/Β συστημάτων που αποκόπηκαν μέσω ΣΤΗΦΟΡ (RIPPLE): 26.7MWh
Συνολική Εκτιμώμενη Ενέργεια που περικόπηκε: 562.9 MWh
Ποσοστό Ενέργειας που περικόπηκε: 42.04%
Ημερομηνία Περικοπής: 11/11/2026
Ώρα Έναρξης Περικοπής (Ομάδας 1, χωρίς προτεραιότητα)  8:30
Ώρα Λήξης Περικοπής (Ομάδας 1, χωρίς προτεραιότητα)  11:45
Συνολική Εκτιμώμενη Ενέργεια της ημέρας: 1090.4 MWh
Συνολική Εκτιμώμενη Ενέργεια που περικόπηκε: 199 MWh
Ποσοστό Ενέργειας που περικόπηκε: 18.25%
`;

/** The one day of March 2026 that the operator reported in English. */
const ENGLISH = `
Date of Curtailment: 27/03/2026
Start of Curtailment (G1 - non Priority)  7:30  Start of Curtailment (G2 - Priority)  8:30
End of Curtailment (G1 - non Priority)  17:30  End of Curtailment (G2 - Priority)  17:30
Start of cut-off: 08:45  End of cut-off: 17:30
Total Estimated Energy of the day: 2209.6 MWh  Total Est. Energy of the cut-off PV systems using RIPPLE: 379.1MWh
Total Estimated Curtailed Energy: 1774.8 MWh  Total Est. Energy of the cut-off PV systems using IoT: 474.2MWh
Percentage of Curtailed Energy: 80.32%
`;

const report = (month: string) => `/app/uploads/2026/12/ΠΕΡΙΚΟΠΕΣ_${month}.pdf`;

describe("the operator's reports", () => {
  it("are read day by day, with the hours of the cut", () => {
    expect(parseCutDays(NOVEMBER)).toEqual([
      { day: "2026-11-12", mwh: 562.9, from: 525, to: 825 },
      { day: "2026-11-11", mwh: 199, from: 510, to: 705 },
    ]);
    expect(parseCutDays(ENGLISH)).toEqual([{ day: "2026-03-27", mwh: 1774.8, from: 450, to: 1050 }]);
  });

  it("are refused when a day has no energy or no hours", () => {
    expect(() => parseCutDays(NOVEMBER.replace("562.9 MWh", ""))).toThrow("unreadable report: : 12/11/2026");
    expect(() => parseCutDays(NOVEMBER.replace(/8:30|11:45/g, ""))).toThrow("unreadable report: : 11/11/2026");
    expect(() => parseCutDays("Ετήσια έκθεση")).toThrow("unreadable report: Ετήσια έκθεση");
  });

  it("are taken from the page by month, with a year's report as its December", () => {
    const links = [report("10_2026"), encodeURI(report("11_2026")), report("2025"), "/app/uploads/2026/06/QandA_PV_gr.pdf"];
    const html = links.map((href) => `<a href="${href}">x</a>`).join("\n");
    expect(reportUrls(html).map(decodeURI)).toEqual(
      ["11_2026", "10_2026", "2025"].map((month) => `https://www.eac.com.cy${report(month)}`),
    );
  });
});

describe("Cyprus", () => {
  it("loses each day's energy during the hours of its cut", () => {
    const cyprus = buildCyprusRegion(parseCutDays(NOVEMBER), NOW);
    expect(cyprus.totalTWh).toBeCloseTo((562.9 + 199) / 1e6, 12);
    // 8:45 to 13:45 in Cyprus is 6:45 to 11:45 UTC in winter, and 8:30 to 11:45 is 6:30 to 9:45.
    const [twelfth, eleventh] = [562.9 / 5, 199 / 3.25];
    expect(cyprus.profile[7]).toBeCloseTo((twelfth + eleventh) / 30 / 1000, 12);
    expect(cyprus.profile[11]).toBeCloseTo((twelfth * 0.75) / 30 / 1000, 12);
    expect(cyprus.profile[5]).toBe(0);
    expect(cyprus.profile[12]).toBe(0);
    expect(cyprus).toMatchObject({
      wasteStatus: "measured",
      sourceStatus: "live",
      lastUpdated: "2026-11-12T21:45:00.000Z",
    });
    expect(cyprus.sourceNote).toContain("from 2026-10-14 to 2026-11-12, 2 days with a cut");
  });

  it("uses the summer clock in summer, and on the day it starts", () => {
    const summer = buildCyprusRegion([{ day: "2026-03-29", mwh: 30, from: 600, to: 660 }], NOW);
    expect(summer.profile[7]).toBeCloseTo(30 / 30 / 1000, 12);
    expect(summer.totalTWh).toBeCloseTo(30 / 1e6, 12);
  });

  it("leaves out what is older than 30 days, and says so when the reports have stopped", () => {
    const day = (d: string) => ({ day: d, mwh: 100, from: 600, to: 720 });
    const cyprus = buildCyprusRegion([day("2026-10-01"), day("2026-10-02"), day("2026-10-31")], NOW);
    expect(cyprus.totalTWh).toBeCloseTo(200 / 1e6, 12);
    expect(cyprus.sourceStatus).toBe("degraded");
  });
});

describe("the loader", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the newest two reports", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(decodeURI(url));
      const links = ["09_2026", "10_2026", "11_2026"].map((month) => `<a href="${report(month)}">x</a>`);
      return new Response(links.join("\n"), { status: 200 });
    });
    vi.mocked(pdfToText)
      .mockResolvedValueOnce(NOVEMBER)
      .mockResolvedValueOnce(NOVEMBER.replaceAll("/11/2026", "/10/2026"));
    const cyprus = await loadCyprus(NOW);
    expect(asked.slice(1)).toEqual(["11_2026", "10_2026"].map((month) => `https://www.eac.com.cy${report(month)}`));
    expect(cyprus.lastUpdated).toBe("2026-11-12T21:45:00.000Z");
  });

  it("fails when the page has too few reports", async () => {
    vi.stubGlobal("fetch", async () => new Response(`<a href="${report("11_2026")}">x</a>`, { status: 200 }));
    await expect(loadCyprus(NOW)).rejects.toThrow("1 reports on the page");
  });
});
