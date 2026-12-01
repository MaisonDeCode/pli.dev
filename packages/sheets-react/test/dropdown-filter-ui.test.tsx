// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { PliSheet } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let answer = true;
let asked: string[] = [];

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  answer = true;
  asked = [];
  window.confirm = (m?: string) => (asked.push(String(m)), answer);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const pointer = (type: string, xy: { clientX: number; clientY: number }) => act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy })));
const click = (row: number, col: number) => (pointer("pointerdown", cellXY(row, col)), pointer("pointerup", cellXY(row, col)));
const key = (k: string, init: KeyboardEventInit = {}) => act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })));
const type = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(sink(), text);
    sink().dispatchEvent(new Event("input", { bubbles: true }));
  });
const btn = (e: Element, init: MouseEventInit = {}) => act(() => void e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init })));
const dataMenu = () => [...host.querySelectorAll<HTMLElement>(".pli-menubar button")].find((b) => b.textContent === "Data")!;
const item = (text: string) => [...document.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemcheckbox]")].find((e) => e.textContent?.includes(text))!;

function mount(setup: (s: SheetSession) => void) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1", "Lists"]), { now: () => 45000 });
  setup(session);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}

const list = () => host.querySelector<HTMLElement>(".pli-grid-choicelist");
const shown = () => [...host.querySelectorAll<HTMLElement>(".pli-grid-choicelist [role=option]")].map((e) => e.textContent?.replace("✓", ""));
const withLists = (x: SheetSession, extra: object = {}) => {
  x.setValues("Lists", "A1", [["Red"], ["Green"], ["Dark red"], ["Blue"]]);
  x.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["B1:B3"], ...extra });
};

describe("typing in a dropdown cell", () => {
  it("opens the list on the first key and narrows it to what matches, those that start with the text first", () => {
    mount((x) => withLists(x));
    click(1, 2);
    expect(list()).toBeNull();
    type("r");
    expect(list()).not.toBeNull();
    expect(shown()).toEqual(["Red", "Green", "Dark red"]); // "Red" starts with it; the others have it inside
    type("re");
    expect(shown()).toEqual(["Red", "Green", "Dark red"]);
    type("RED");
    expect(shown()).toEqual(["Red", "Dark red"]);
    type("dark");
    expect(shown()).toEqual(["Dark red"]);
  });

  it("is a combobox over a listbox, and says which option is active", () => {
    mount((x) => withLists(x));
    click(1, 2);
    type("e");
    const field = sink();
    expect(field.getAttribute("role")).toBe("combobox");
    expect(field.getAttribute("aria-expanded")).toBe("true");
    expect(field.getAttribute("aria-haspopup")).toBe("listbox");
    const box = q("[role=listbox]");
    expect(field.getAttribute("aria-controls")).toBe(box.id);
    // the first match is ahead of the rest, since this list refuses what it doesn't hold
    expect(field.getAttribute("aria-activedescendant")).toBe(box.querySelector("[role=option]")!.id);
    expect(box.querySelector("[role=option]")!.getAttribute("aria-selected")).toBe("true");
    key("ArrowDown");
    const second = box.querySelectorAll("[role=option]")[1]!;
    expect(field.getAttribute("aria-activedescendant")).toBe(second.id);
    expect(second.getAttribute("aria-selected")).toBe("true");
    expect(q(".pli-grid-announce").textContent).toContain("matches");
  });

  it("shows a No matches row when nothing matches, and nothing else", () => {
    mount((x) => withLists(x));
    click(1, 2);
    type("zzz");
    expect(list()!.textContent).toBe("No matches");
    expect(host.querySelector("[role=listbox]")).toBeNull();
    expect(sink().getAttribute("aria-expanded")).toBe("false");
    expect(q(".pli-grid-announce").textContent).toContain("No matches");
  });

  it("moves through the matches with the arrow keys and picks with Enter", () => {
    const s = mount((x) => withLists(x));
    click(1, 2);
    type("e");
    const current = () => host.querySelector("[role=option][aria-selected=true]")!.textContent;
    expect(current()).toContain("Red");
    key("ArrowDown");
    key("ArrowDown");
    expect(current()).toContain("Dark red");
    key("ArrowUp");
    key("ArrowUp");
    key("ArrowUp"); // round the top to the last
    expect(current()).toContain("Blue");
    key("Enter");
    expect(s.cell("Sheet1", "B1")?.v).toBe("Blue");
    expect(list()).toBeNull();
    expect(sink().hasAttribute("data-editing")).toBe(false);
  });

  it("takes the best match with Enter where the list refuses anything else", () => {
    const s = mount((x) => withLists(x));
    click(1, 2);
    type("gr");
    key("Enter");
    expect(s.cell("Sheet1", "B1")?.v).toBe("Green");
  });

  it("picks a match by clicking it", () => {
    const s = mount((x) => withLists(x));
    click(1, 2);
    type("blu");
    btn([...host.querySelectorAll<HTMLElement>(".pli-grid-choicelist .pli-choice-item")].find((e) => e.textContent?.includes("Blue"))!);
    expect(s.cell("Sheet1", "B1")?.v).toBe("Blue");
    expect(list()).toBeNull();
  });

  it("closes the list and leaves the cell as it was on Escape", () => {
    const s = mount((x) => {
      withLists(x);
      x.setCell("Sheet1", "B1", "Red");
    });
    click(1, 2);
    type("gre");
    expect(list()).not.toBeNull();
    key("Escape");
    expect(list()).toBeNull();
    expect(s.cell("Sheet1", "B1")?.v).toBe("Red");
    expect(sink().hasAttribute("data-editing")).toBe(false);
  });

  it("refuses text that isn't in the list when the rule stops it, as it always did", () => {
    const s = mount((x) => withLists(x));
    click(1, 2);
    type("zzz");
    key("Enter");
    expect(s.cell("Sheet1", "B1")).toBeUndefined();
    expect(sink().hasAttribute("data-editing")).toBe(true);
    expect(q(".pli-notice").textContent).toContain("Choose one of the values in the list.");
  });

  it("asks before taking text that isn't in the list when the rule only warns, and keeps text that matches nothing highlighted", () => {
    const s = mount((x) => withLists(x, { alert: "warning" }));
    click(1, 2);
    type("Gre");
    // a warning list keeps what was typed: nothing is highlighted ahead, so Enter doesn't swap the text
    expect(host.querySelector("[role=option][aria-selected=true]")).toBeNull();
    answer = false;
    key("Enter");
    expect(asked).toHaveLength(1);
    expect(s.cell("Sheet1", "B1")).toBeUndefined();
    answer = true;
    key("Enter");
    expect(s.cell("Sheet1", "B1")?.v).toBe("Gre");
  });

  it("takes any text when the rule has no alert", () => {
    const s = mount((x) => withLists(x, { alert: "none" }));
    click(1, 2);
    type("Purple");
    expect(list()!.textContent).toBe("No matches");
    key("Enter");
    expect(s.cell("Sheet1", "B1")?.v).toBe("Purple");
    expect(asked).toHaveLength(0);
  });

  it("works for choices typed into the validation, which make a dropdown cell", () => {
    const s = mount((x) => x.setControl("Sheet1", "A1", { type: "dropdown", strict: true, options: [{ value: "Todo" }, { value: "Doing" }, { value: "Done" }] }));
    click(1, 1);
    type("do");
    expect(shown()).toEqual(["Doing", "Done", "Todo"]);
    type("one");
    key("Enter");
    expect(s.cell("Sheet1", "A1")?.v).toBe("Done");
    click(1, 1);
    type("x");
    expect(list()!.textContent).toBe("No matches");
    key("Enter");
    expect(s.cell("Sheet1", "A1")?.v).toBe("Done"); // a strict dropdown refuses it
    expect(q(".pli-notice").textContent).toContain("isn't one of the choices");
  });

  it("shows no list for a cell that has none, a formula, or a hidden arrow", () => {
    mount((x) => {
      withLists(x);
      x.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["C1"], hideArrow: true });
    });
    click(1, 1);
    type("r");
    expect(list()).toBeNull();
    key("Escape");
    click(1, 3);
    type("r");
    expect(list()).toBeNull();
    key("Escape");
    click(1, 2);
    type("=SUM(1");
    expect(list()).toBeNull();
    expect(sink().getAttribute("role")).toBeNull();
  });

  it("stays shut while a cell is edited as it is, until the text changes", () => {
    mount((x) => {
      withLists(x);
      x.setCell("Sheet1", "B1", "Red");
    });
    click(1, 2);
    key("F2");
    expect(sink().hasAttribute("data-editing")).toBe(true);
    expect(list()).toBeNull();
    type("Redd");
    expect(list()).not.toBeNull();
  });

  it("narrows by the last item in a cell that takes several, and toggles the pick in", () => {
    const s = mount((x) => withLists(x, { multiple: true }));
    act(() => s.setCell("Sheet1", "B1", "'Red"));
    click(1, 2);
    type("Red, bl");
    expect(shown()).toEqual(["Blue"]);
    key("Enter");
    expect(s.cell("Sheet1", "B1")?.v).toBe("Red, Blue");
  });

  it("goes with the cell when the sheet scrolls", () => {
    mount((x) => withLists(x));
    click(1, 2);
    type("r");
    const top = parseFloat(list()!.style.top);
    expect(top).toBe(46); // under row 1: the column header (24px), the row (20px) and a little room
    const scrollTo = (y: number) =>
      act(() => {
        const scroller = q(".pli-grid-scroller");
        scroller.scrollTop = y;
        scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
      });
    scrollTo(10);
    expect(parseFloat(list()!.style.top)).toBe(top - 10);
    scrollTo(20); // the cell is out of sight under the column headings, and so is its list
    expect(list()).toBeNull();
    scrollTo(0);
    expect(parseFloat(list()!.style.top)).toBe(top);
  });
});
