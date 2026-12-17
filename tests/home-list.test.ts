// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { holdListWhilePressed, homeRowKey, updateHomeList } from "../src/components/rail-rows.js";

// The home page's cyan list is redrawn by renderAt() every frame while the
// clock plays. It must keep its region links in place unless the rows
// themselves change, or a click or Enter never lands (review of #1955).

const region = (id: string, name = id) => ({ id, name, country: "USA" });
const row = (id: string, rank: number, value: string, extra = {}) => ({
  rank, region: region(id), fuel: "wind", bucket: "measured", value, ...extra,
});

afterEach(() => { document.body.innerHTML = ""; });

describe("homeRowKey", () => {
  it("ignores the value and title, and nothing else", () => {
    const a = row("spp-wind", 1, "3.1", { title: "x" });
    expect(homeRowKey(a)).toBe(homeRowKey(row("spp-wind", 1, "3.4", { title: "y" })));
    expect(homeRowKey(a)).not.toBe(homeRowKey(row("spp-wind", 2, "3.1")));
    expect(homeRowKey(a)).not.toBe(homeRowKey({ ...a, stale: true }));
    expect(homeRowKey(a)).not.toBe(homeRowKey({ ...a, bucket: "estimated" }));
  });
});

describe("updateHomeList", () => {
  function setup() {
    document.body.innerHTML = '<ol id="list"></ol>';
    return document.getElementById("list") as HTMLOListElement;
  }

  it("updates values in place while the rows stay the same, keeping the links", () => {
    const list = setup();
    expect(updateHomeList(list, [row("a", 1, "3.1"), row("b", 2, "2.0")])).toBe(true);
    const link = list.querySelector("a")!;
    expect(updateHomeList(list, [row("a", 1, "3.2"), row("b", 2, "1.9")])).toBe(false);
    expect(list.querySelector("a")).toBe(link);
    expect([...list.querySelectorAll(".c2-value")].map((el) => el.textContent)).toEqual(["3.2 GW", "1.9 GW"]);
  });

  it("updates a row's title in place", () => {
    const list = setup();
    updateHomeList(list, [row("a", 1, "12%", { unit: "", title: "3.10 GW at this hour" })]);
    updateHomeList(list, [row("a", 1, "12%", { unit: "", title: "3.20 GW at this hour" })]);
    expect(list.querySelector("li")!.getAttribute("title")).toBe("3.20 GW at this hour");
  });

  it("rebuilds when the order changes, and keeps the focus on the same region", () => {
    const list = setup();
    updateHomeList(list, [row("a", 1, "3.1"), row("b", 2, "2.0")]);
    (list.querySelector('a[href="./region/b"]') as HTMLAnchorElement).focus();
    expect(updateHomeList(list, [row("b", 1, "3.3"), row("a", 2, "3.0")])).toBe(true);
    expect(list.querySelector("li a")!.getAttribute("href")).toBe("./region/b");
    expect(document.activeElement!.getAttribute("href")).toBe("./region/b");
  });

  it("keeps section headings in the shape", () => {
    const list = setup();
    updateHomeList(list, [row("a", 1, "12%"), { head: "No measured share · 3 regions" }, row("c", 0, "Circular")]);
    expect(list.querySelector(".c2-item-head")!.textContent).toBe("No measured share · 3 regions");
    expect(updateHomeList(list, [row("a", 1, "13%"), { head: "No measured share · 3 regions" }, row("c", 0, "Circular")])).toBe(false);
    expect(updateHomeList(list, [row("a", 1, "13%"), { head: "No measured share · 4 regions" }, row("c", 0, "Circular")])).toBe(true);
  });

  it("moves the focus to the link in the same place when the focused region leaves the list", () => {
    const list = setup();
    updateHomeList(list, [row("a", 1, "3.1"), row("b", 2, "2.0"), row("c", 3, "1.0")]);
    (list.querySelector('a[href="./region/b"]') as HTMLAnchorElement).focus();
    updateHomeList(list, [row("a", 1, "3.1"), row("c", 2, "2.2"), row("d", 3, "1.1")]);
    expect(document.activeElement!.getAttribute("href")).toBe("./region/c");
  });

  it("holds only for the main button, and a context menu releases the hold", () => {
    const list = setup();
    const release = holdListWhilePressed(list);
    updateHomeList(list, [row("a", 1, "3.1"), row("b", 2, "2.0")]);
    const press = (button: number) => {
      const event = new MouseEvent("pointerdown", { bubbles: true, button });
      list.querySelector("a")!.dispatchEvent(event);
    };
    press(2);
    expect(list.dataset.pressed).toBeUndefined();
    press(0);
    expect(list.dataset.pressed).toBe("true");
    window.dispatchEvent(new Event("contextmenu"));
    expect(list.dataset.pressed).toBeUndefined();
    release();
  });

  it("waits to rebuild while a pointer is pressed in the list", () => {
    const list = setup();
    const release = holdListWhilePressed(list);
    updateHomeList(list, [row("a", 1, "3.1"), row("b", 2, "2.0")]);
    list.querySelector("a")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(updateHomeList(list, [row("b", 1, "3.3"), row("a", 2, "3.0")])).toBe(false);
    expect(list.querySelector("li a")!.getAttribute("href")).toBe("./region/a");
    window.dispatchEvent(new Event("pointerup"));
    expect(updateHomeList(list, [row("b", 1, "3.3"), row("a", 2, "3.0")])).toBe(true);
    release();
  });
});
