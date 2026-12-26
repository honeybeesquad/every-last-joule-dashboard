import { describe, expect, it } from "vitest";
import { countedTotal, groupCountedSystems, readCountedSystems } from "../src/lib/counted-by-year";

const HEAD = "system,name,energy,year,curtailed_gwh,sum_of,counted_by,source_name,source_url,page,research_table,counts,notes";
const row = (system: string, energy: string, year: number, gwh: number) =>
  `${system},Grid ${system},${energy},${year},${gwh},,Operator,"Report, ${year}",https://example.org/${year},7,table.csv,"Wind, not solar.",`;

const systems = readCountedSystems(
  [
    HEAD,
    row("a", "wind", 2020, 10.5),
    row("a", "wind", 2021, 20),
    row("a", "wind", 2022, 30),
    row("b", "wind and solar", 2020, 1),
    row("b", "wind and solar", 2021, 2),
    row("b", "wind and solar", 2022, 3.25),
    row("late", "renewables", 2021, 5),
    row("late", "renewables", 2022, 6),
    row("once", "wind", 2020, 7),
    row("dam", "hydro", 2022, 8),
  ].join("\n"),
);

describe("readCountedSystems", () => {
  it("puts the years of a grid together, with the source of each", () => {
    expect(systems.map(({ id }) => id)).toEqual(["a", "b", "late", "once", "dam"]);
    expect(systems[0]).toMatchObject({ name: "Grid a", energy: "wind", counts: "Wind, not solar.", countedBy: "Operator" });
    expect([...systems[0].gwh]).toEqual([[2020, 10.5], [2021, 20], [2022, 30]]);
    expect(systems[0].sources[1]).toEqual({ year: 2021, name: "Report, 2021", url: "https://example.org/2021", page: "7" });
  });
});

describe("groupCountedSystems", () => {
  const groups = groupCountedSystems(systems);
  const ids = (group: { id: string }[]) => group.map(({ id }) => id);

  it("adds up only wind and solar that is counted in every year", () => {
    expect(groups.years).toEqual([2020, 2021, 2022]);
    expect(ids(groups.everyYear)).toEqual(["a", "b"]);
    expect(groups.years.map((year) => countedTotal(groups.everyYear, year))).toEqual([11.5, 22, 33.25]);
  });

  it("keeps grids that are counted from a later year apart, and hydro too", () => {
    expect(ids(groups.later)).toEqual(["late"]);
    expect(ids(groups.hydro)).toEqual(["dam"]);
  });

  it("leaves out a grid with a single year, which has nothing to be compared with", () => {
    expect([...groups.everyYear, ...groups.later, ...groups.hydro].map(({ id }) => id)).not.toContain("once");
  });
});

describe("countedTotal", () => {
  it("does not add up a year that a grid lacks", () => {
    expect(() => countedTotal(systems, 2020)).toThrow("late has no count for 2020");
  });
});
