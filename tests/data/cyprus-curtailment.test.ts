import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCyprusRegion, loadCyprus, parseCutDays, reportsOn } from "../../src/data/cyprus-curtailment.json.js";
import { pdfToText } from "../../src/lib/pdf-text.js";

vi.mock("../../src/lib/pdf-text.js", () => ({ pdfToText: vi.fn() }));

const NOW = new Date("2026-12-25T01:30:00Z");

/** Two days of EAC's November 2026 report, as the PDF's text comes out: the labels wrap round the values. */
const NOVEMBER = `
Ημερομηνία Περικοπής: 08/11/2026  Αποκοπή Φ/Β συστημάτων μέσω ΣΤΗΦΟΡ (RIPPLE) και IoT:
Ώρα Έναρξης Περικοπής
(Ομάδας 1, χωρίς  7:30
προτεραιότητα)
Ώρα Έναρξης Περικοπής  Περιοχή/ες αποκοπής μέσω ΣΤΗΦΟΡ (RIPPLE): NIC 3, LAR 1, LAR 2, LIM 1,
8:00
(Ομάδας 2, Προτεραιότητα)  PAF 2
Περιοχή/ες αποκοπής μέσω IoT: PV-NIC2, PV-NIC3, PV-NIC5, PV-NIC6, PV- NIC7, PV-LIM1, PV-LIM2, PV-LIM4, PV-PAF2, PV-PAF3, PV -ARTICLE 102, PV -
Ώρα Λήξης Περικοπής  PROD 1, PV- NPZEX1
(Ομάδας 1, χωρίς  15:30
προτεραιότητα)
Ώρα Λήξης Περικοπής  15:45
(Ομάδας 2, Προτεραιότητα)  Οδηγία από ΔΣΜΚ: ΝΑΙ
Ώρα Έναρξης Αποκοπής: 07:15  Ώρα Λήξης Αποκοπής: 18:15
Λόγος Περικοπής: Περιορισμός παραγωγής ΑΠΕ λογω χαμηλής φόρτισης ηλεκτρικού συστήματος
Συνολική Εκτιμώμενη  Συνολική Εκτιμώμενη Ενέργεια των Φ/Β συστημάτων που αποκόπηκαν
1745.2 MWh
Ενέργεια της ημέρας:  μέσω ΣΤΗΦΟΡ (RIPPLE): 355.5MWh
Συνολική Εκτιμώμενη  Συνολική Εκτιμώμενη Ενέργεια των Φ/Β συστημάτων που αποκόπηκαν
1370 MWh
Ενέργεια που περικόπηκε:  μέσω IoT: 373MWh
Ποσοστό Ενέργειας που  78.56%
περικόπηκε:
ΦΒ Παραγωγή στο ΣΤΗΔ στις 08/11/2026 (ώρα περικοπής: 07:30 - 15:30)
Ημερομηνία Περικοπής: 11/11/2026
Ώρα Έναρξης Περικοπής (Ομάδας 1, χωρίς προτεραιότητα)  8:30
Ώρα Λήξης Περικοπής (Ομάδας 1, χωρίς προτεραιότητα)  11:45
Συνολική Εκτιμώμενη Ενέργεια της ημέρας: 1090.4 MWh
Συνολική Εκτιμώμενη Ενέργεια που περικόπηκε: 199 MWh
Ποσοστό Ενέργειας που περικόπηκε: 18.25%
ΦΒ Παραγωγή στο ΣΤΗΔ στις 11/11/2026 (ώρα περικοπής: 08:30 - 11:45)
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
Scada PVs Generation on 27/03/2026 (curtailment time: 07:30 - 17:30)
`;

const report = (month: string) => `/app/uploads/2026/12/ΠΕΡΙΚΟΠΕΣ_${month}.pdf`;
const pageOf = (links: string[]) => links.map((href) => `<a href="${href}">x</a>`).join("\n");

describe("the operator's reports", () => {
  it("are read day by day, with the hours of the cut", () => {
    expect(parseCutDays(NOVEMBER)).toEqual([
      { day: "2026-11-08", mwh: 1370, from: 450, to: 930 },
      { day: "2026-11-11", mwh: 199, from: 510, to: 705 },
    ]);
    expect(parseCutDays(ENGLISH)).toEqual([{ day: "2026-03-27", mwh: 1774.8, from: 450, to: 1050 }]);
  });

  it("are refused when a day has no energy or no hours", () => {
    expect(() => parseCutDays(NOVEMBER.replace("1370 MWh", ""))).toThrow("unreadable report: : 08/11/2026");
    expect(() => parseCutDays(NOVEMBER.replace("08:30 - 11:45", ""))).toThrow("unreadable report: : 11/11/2026");
    expect(() => parseCutDays("Ετήσια έκθεση")).toThrow("unreadable report: Ετήσια έκθεση");
  });

  it("are taken from the page month by month, newest first, once the month is over", () => {
    const links = [report("10_2026"), encodeURI(report("11_2026")), report("12_2026"), report("2025"), "/app/uploads/2026/06/QandA_PV_gr.pdf"];
    expect(reportsOn(pageOf(links), "2026-12-25").map(({ url, month }) => [decodeURI(url), month])).toEqual([
      [`https://www.eac.com.cy${report("11_2026")}`, "2026-11"],
      [`https://www.eac.com.cy${report("10_2026")}`, "2026-10"],
    ]);
  });

  it("are found under the name of a second upload, and a name without a month is logged", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const links = [report("11_2026-1"), report("10_2026 (2)"), report("2025"), report("ΝΟΕ_2026")];
    expect(reportsOn(pageOf(links), "2026-12-25").map(({ month }) => month)).toEqual(["2026-11", "2026-10"]);
    expect(warn.mock.calls).toEqual([["EAC Cyprus: no month in the name of the report ΠΕΡΙΚΟΠΕΣ_ΝΟΕ_2026.pdf"]]);
    warn.mockRestore();
  });
});

describe("Cyprus", () => {
  it("loses each day's energy during the hours of its cut", () => {
    const cyprus = buildCyprusRegion(parseCutDays(NOVEMBER), "2026-11-30", NOW);
    expect(cyprus.totalTWh).toBeCloseTo((1370 + 199) / 1e6, 12);
    // 7:30 to 15:30 in Cyprus is 5:30 to 13:30 UTC in winter, and 8:30 to 11:45 is 6:30 to 9:45.
    const [eighth, eleventh] = [1370 / 8, 199 / 3.25];
    expect(cyprus.profile[7]).toBeCloseTo((eighth + eleventh) / 30 / 1000, 12);
    expect(cyprus.profile[13]).toBeCloseTo((eighth * 0.5) / 30 / 1000, 12);
    expect(cyprus.profile[4]).toBe(0);
    expect(cyprus.profile[14]).toBe(0);
    expect(cyprus).toMatchObject({
      wasteStatus: "measured",
      sourceStatus: "live",
      lastUpdated: "2026-11-30T21:45:00.000Z",
    });
    expect(cyprus.sourceNote).toContain("from 2026-11-01 to 2026-11-30, 2 days with a cut");
  });

  it("uses the summer clock in summer, and on the day it starts", () => {
    const summer = buildCyprusRegion([{ day: "2026-03-29", mwh: 30, from: 600, to: 660 }], "2026-03-31", NOW);
    expect(summer.profile[7]).toBeCloseTo(30 / 30 / 1000, 12);
    expect(summer.totalTWh).toBeCloseTo(30 / 1e6, 12);
  });

  it("counts the days after the last cut, which the report covers too", () => {
    const quiet = buildCyprusRegion([{ day: "2026-10-31", mwh: 100, from: 600, to: 720 }], "2026-11-30", NOW);
    expect(quiet).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", sourceStatus: "live" });
  });

  it("counts both cuts of a day, and a block that is printed twice once", () => {
    const morning = { day: "2026-11-08", mwh: 400, from: 450, to: 605 };
    const afternoon = { day: "2026-11-08", mwh: 900, from: 600, to: 930 };
    const cyprus = buildCyprusRegion([morning, afternoon, { ...morning }], "2026-11-30", NOW);
    expect(cyprus.totalTWh).toBeCloseTo(1300 / 1e6, 12);
    expect(cyprus.sourceNote).toContain("1 day with a cut");
  });

  it("leaves out what is older than 30 days, and says so when the reports have stopped", () => {
    const day = (d: string) => ({ day: d, mwh: 100, from: 600, to: 720 });
    const cyprus = buildCyprusRegion([day("2026-10-01"), day("2026-10-02"), day("2026-10-31")], "2026-10-31", NOW);
    expect(cyprus.totalTWh).toBeCloseTo(200 / 1e6, 12);
    expect(cyprus.sourceStatus).toBe("degraded");
  });
});

describe("the loader", () => {
  /** Answers every request with the operator's page, and returns the list of what was asked for. */
  function servePage(...months: string[]): string[] {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(decodeURI(url));
      return new Response(pageOf(months.map(report)), { status: 200 });
    });
    return asked;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(pdfToText).mockReset();
  });

  it("reads the newest monthly report", async () => {
    const asked = servePage("09_2026", "10_2026", "11_2026", "2025");
    vi.mocked(pdfToText).mockResolvedValueOnce(NOVEMBER);
    const cyprus = await loadCyprus(NOW);
    expect(asked.slice(1)).toEqual([`https://www.eac.com.cy${report("11_2026")}`]);
    expect(cyprus.lastUpdated).toBe("2026-11-30T21:45:00.000Z");
  });

  it("reads January's beside February's, which is too short for the 30 days", async () => {
    const march = new Date("2027-03-15T06:00:00Z");
    const asked = servePage("01_2027", "02_2027");
    vi.mocked(pdfToText)
      .mockResolvedValueOnce(NOVEMBER.replaceAll("/11/2026", "/02/2027"))
      .mockResolvedValueOnce(NOVEMBER.replaceAll("08/11/2026", "30/01/2027").replaceAll("11/11/2026", "29/01/2027"));
    const cyprus = await loadCyprus(march);
    expect(asked.slice(1)).toEqual(["02_2027", "01_2027"].map((month) => `https://www.eac.com.cy${report(month)}`));
    expect(cyprus.sourceNote).toContain("from 2027-01-30 to 2027-02-28, 3 days with a cut");

    servePage("02_2027", "02_2027");
    await expect(loadCyprus(march)).rejects.toThrow("need the report of 2027-01");
  });

  it("fails when the page has no monthly report", async () => {
    servePage("2025");
    await expect(loadCyprus(NOW)).rejects.toThrow("no monthly report on the page");
  });
});
