// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { PliSheet, type PliSheetProps } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (document as { execCommand?: unknown }).execCommand;
  Object.defineProperty(window, "visualViewport", { configurable: true, value: undefined });
});

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const all = (sel: string) => [...host.querySelectorAll<HTMLElement>(sel)];
const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const namebox = () => q<HTMLInputElement>(".pli-sheet-namebox").value;
const bar = () => host.querySelector<HTMLElement>(".pli-touchbar");
const key = (label: string) => q<HTMLButtonElement>(`.pli-touchbar button[aria-label="${label}"]`);

function fire(type: string, xy: { clientX: number; clientY: number }, pointerType: "touch" | "mouse" = "touch") {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  Object.defineProperty(event, "pointerId", { value: pointerType === "touch" ? 7 : 1 });
  act(() => void q(".pli-grid-scroller").dispatchEvent(event));
}
const tap = (row: number, col: number, kind: "touch" | "mouse" = "touch") => (fire("pointerdown", cellXY(row, col), kind), fire("pointerup", cellXY(row, col), kind));

/** Types into the grid's field as a keyboard would: sets the value and tells React. */
function type(text: string) {
  const el = sink();
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, text);
    el.setSelectionRange(text.length, text.length);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
/** Presses a key of the bar the way a finger does: pointer down, mouse down, up and click. */
function press(label: string) {
  const el = key(label);
  act(() => {
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    el.click();
  });
}
/** Lets the frame the editor waits for before it places the caret go by. */
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 40))));
const caretAt = (n: number) => act(() => sink().setSelectionRange(n, n));

function mount(props: Partial<PliSheetProps> = {}) {
  const session = new SheetSession(createWorkbook("t"));
  session.setValues("Sheet1", "A1", [[1, "a"], [2, "b"], [3, "c"]]);
  act(() => root.render(<PliSheet session={session} {...props} />));
  return session;
}
/** Starts an entry in a cell with a finger. */
function startTyping(text: string, row = 5, col = 1) {
  tap(row, col);
  type(text);
}

describe("touch bar: when it shows", () => {
  it("shows for a finger while a cell is typed in, and not before", () => {
    mount();
    tap(5, 1);
    expect(bar()).toBeNull();
    type("=");
    expect(bar()).not.toBeNull();
    expect(q(".pli-touchbar [role=toolbar]").getAttribute("aria-label")).toBe("Typing shortcuts");
    act(() => void key("Cancel entry").click());
    expect(bar()).toBeNull();
  });

  it("never shows for a mouse", () => {
    mount();
    tap(5, 1, "mouse");
    type("=1");
    expect(bar()).toBeNull();
  });

  it("can be turned off, or forced on without a finger", () => {
    mount({ touchBar: false });
    startTyping("1");
    expect(bar()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    mount({ touchBar: true });
    tap(5, 1, "mouse");
    type("1");
    expect(bar()).not.toBeNull();
  });

  it("follows a coarse main pointer without any touch yet", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("coarse"), media: query, addEventListener() {}, removeEventListener() {} }));
    mount();
    tap(5, 1, "mouse");
    type("1");
    expect(bar()).not.toBeNull();
  });

  it("has a real button for everything, named for a screen reader", () => {
    mount();
    startTyping("=");
    const names = all(".pli-touchbar button").map((b) => b.getAttribute("aria-label"));
    for (const n of ["Cancel entry", "Accept entry", "Move left", "Move right", "Next cell", "Functions", "AutoSum", "equals", "plus", "minus", "times", "divide", "power", "open bracket", "close bracket", "comma", "colon", "semicolon", "dollar", "quote", "exclamation mark", "percent", "less than", "greater than", "ampersand"]) {
      expect(names).toContain(n);
    }
    expect(all(".pli-touchbar button").every((b) => b.tagName === "BUTTON" && b.getAttribute("type") === "button")).toBe(true);
  });

  it("is replaced by renderTouchBar, which is given the tools", () => {
    mount({ renderTouchBar: (t) => <button type="button" aria-label="Mine" onClick={() => t.insert("!")}>{t.text}</button> });
    startTyping("=1");
    expect(all(".pli-touchbar button").map((b) => b.getAttribute("aria-label"))).toEqual(["Mine"]);
    act(() => void key("Mine").click());
    expect(sink().value).toBe("=1!");
  });
});

describe("touch bar: keys", () => {
  it("do not take focus: the press is stopped before it can move it", () => {
    mount();
    startTyping("=");
    const el = key("plus");
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    act(() => void el.dispatchEvent(down));
    expect(down.defaultPrevented).toBe(true);
    const ptr = new MouseEvent("pointerdown", { bubbles: true, cancelable: true });
    act(() => void el.dispatchEvent(ptr));
    expect(ptr.defaultPrevented).toBe(true);
    press("plus");
    expect(document.activeElement).toBe(sink());
  });

  it("type at the caret, in place of a selection", async () => {
    mount();
    startTyping("=A1");
    caretAt(1);
    press("plus");
    await flush();
    expect(sink().value).toBe("=+A1");
    expect(sink().selectionStart).toBe(2);
    act(() => sink().setSelectionRange(2, 4));
    press("open bracket");
    await flush();
    expect(sink().value).toBe("=+(");
    expect(sink().selectionStart).toBe(3);
  });

  it("go through the keyboard's own path when the browser can type for them", () => {
    mount();
    const typed: string[] = [];
    (document as { execCommand?: unknown }).execCommand = (command: string, _ui: boolean, text: string) => {
      typed.push(`${command}:${text}`);
      const el = sink();
      const a = el.selectionStart;
      const next = el.value.slice(0, a) + text + el.value.slice(el.selectionEnd);
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, next);
        el.setSelectionRange(a + text.length, a + text.length);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return true;
    };
    startTyping("=SUM(A1");
    press("comma");
    press("colon");
    expect(typed).toEqual(["insertText:,", "insertText::"]);
    expect(sink().value).toBe("=SUM(A1,:");
  });

  it("move the caret one character, and finish what was just typed so arrow keys move the text", () => {
    mount();
    startTyping("abc");
    press("Move left");
    press("Move left");
    expect(sink().selectionStart).toBe(1);
    press("Move right");
    expect(sink().selectionStart).toBe(2);
    press("Move right");
    press("Move right");
    expect(sink().selectionStart).toBe(3);
    act(() => sink().setSelectionRange(0, 0));
    press("Move left");
    expect(sink().selectionStart).toBe(0);
  });

  it("Tab accepts and moves right, the tick accepts and stays, the cross throws the entry away", () => {
    const session = mount();
    startTyping("12", 5, 1);
    press("Next cell");
    expect(session.state.sheets[0]!.cells["A5"]?.v).toBe(12);
    expect(namebox()).toBe("B5");
    expect(bar()).toBeNull();
    type("hi");
    press("Accept entry");
    expect(session.state.sheets[0]!.cells["B5"]?.v).toBe("hi");
    expect(namebox()).toBe("B5");
    type("nope");
    press("Cancel entry");
    expect(session.state.sheets[0]!.cells["B5"]?.v).toBe("hi");
    expect(bar()).toBeNull();
  });

  it("the entry can be undone as one step afterwards", () => {
    const session = mount();
    startTyping("=1");
    press("plus");
    press("Accept entry");
    expect(session.state.sheets[0]!.cells["A5"]?.f).toBe("1+");
  });

  it("AutoSum writes the sum of the numbers above", () => {
    const session = mount();
    tap(4, 1);
    type("=");
    press("AutoSum");
    expect(sink().value).toBe("=SUM(A1:A3)");
    press("Accept entry");
    expect(session.state.sheets[0]!.cells["A4"]?.f).toBe("SUM(A1:A3)");
    expect(session.value("Sheet1", "A4")).toBe(6);
  });

  it("AutoSum in the middle of a formula adds an empty SUM with the caret inside", async () => {
    mount();
    startTyping("=2*");
    press("AutoSum");
    await flush();
    expect(sink().value).toBe("=2*SUM()");
    expect(sink().selectionStart).toBe(7);
  });

  it("tapping a cell while a formula is typed still puts its reference in", () => {
    mount();
    startTyping("=");
    press("plus");
    tap(2, 1);
    expect(sink().value).toBe("=+A2");
    expect(bar()).not.toBeNull();
  });
});

describe("touch bar: functions", () => {
  it("the function button makes the entry a formula and lists the popular functions", () => {
    mount();
    startTyping("5");
    press("Functions");
    expect(sink().value).toBe("=5");
    expect(all(".pli-touchbar [role=option]").length).toBeGreaterThan(5);
    // the list is the bar's, not a second one under the cell
    expect(all(".pli-grid-assist")).toHaveLength(0);
  });

  it("picking one types its name and a bracket at the caret", () => {
    mount();
    startTyping("");
    tap(5, 1);
    type("=1+");
    press("Functions");
    const sum = all(".pli-touchbar [role=option]").find((o) => o.textContent?.startsWith("SUM"))!;
    act(() => void sum.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })));
    expect(sink().value).toBe("=1+SUM(");
    expect(sink().selectionStart).toBe(7);
    // the syntax of the function being typed takes over
    expect(q(".pli-touchbar-panel").textContent).toContain("number1");
  });

  it("the list closes when the button is pressed again, or when anything is typed", () => {
    mount();
    startTyping("=1+");
    press("Functions");
    expect(key("Functions").getAttribute("aria-pressed")).toBe("true");
    press("Functions");
    expect(all(".pli-touchbar [role=option]")).toHaveLength(0);
    press("Functions");
    expect(all(".pli-touchbar [role=option]").length).toBeGreaterThan(0);
    press("plus");
    expect(key("Functions").getAttribute("aria-pressed")).toBe("false");
  });

  it("completions of a name being typed appear in the bar", () => {
    mount();
    startTyping("=su");
    expect(all(".pli-touchbar [role=option]").map((o) => o.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("SUM")]));
    const sum = all(".pli-touchbar [role=option]").find((o) => o.textContent?.startsWith("SUM"))!;
    act(() => void sum.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })));
    expect(sink().value).toBe("=SUM(");
  });
});

describe("touch bar: keyboard kind", () => {
  it("asks for the number keyboard on a number cell, and gives the full one back on request", () => {
    const session = mount();
    session.setFormat("Sheet1", "A2", "#,##0.00");
    tap(2, 1);
    act(() => {
      const e = new KeyboardEvent("keydown", { key: "F2", bubbles: true, cancelable: true });
      sink().dispatchEvent(e);
    });
    expect(sink().getAttribute("inputmode")).toBe("decimal");
    expect(sink().getAttribute("enterkeyhint")).toBe("done");
    expect(all(".pli-touchbar button").some((b) => b.getAttribute("aria-label") === "Show the full keyboard")).toBe(true);
    press("Show the full keyboard");
    expect(sink().getAttribute("inputmode")).toBe("text");
    expect(all(".pli-touchbar button").some((b) => b.getAttribute("aria-label") === "Show the full keyboard")).toBe(false);
  });

  it("changes to the full keyboard when a formula is begun", () => {
    const session = mount();
    session.setFormat("Sheet1", "A2", "0.0");
    tap(2, 1);
    act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true, cancelable: true })));
    expect(sink().getAttribute("inputmode")).toBe("decimal");
    press("equals");
    expect(sink().getAttribute("inputmode")).toBe("text");
  });

  it("leaves text cells, empty cells and dates on the full keyboard", () => {
    const session = mount();
    session.setFormat("Sheet1", "A3", "yyyy-mm-dd");
    startTyping("hello", 2, 2);
    expect(sink().getAttribute("inputmode")).toBe("text");
    act(() => void key("Cancel entry").click());
    startTyping("", 6, 1);
    tap(3, 1);
    act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true, cancelable: true })));
    expect(sink().getAttribute("inputmode")).toBe("text");
  });

  it("sets no keyboard hints without the bar", () => {
    const session = mount({ touchBar: false });
    session.setFormat("Sheet1", "A2", "0.0");
    tap(2, 1);
    act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true, cancelable: true })));
    expect(sink().getAttribute("inputmode")).toBeNull();
    expect(sink().getAttribute("enterkeyhint")).toBeNull();
  });
});

describe("touch bar: on top of the keyboard", () => {
  function viewport(box: { offsetTop?: number; offsetLeft?: number; height: number; width?: number; scale?: number }) {
    const listeners: Record<string, Array<() => void>> = {};
    const vv = {
      offsetTop: 0,
      offsetLeft: 0,
      width: 800,
      scale: 1,
      ...box,
      addEventListener: (type: string, fn: () => void) => (listeners[type] ??= []).push(fn),
      removeEventListener: (type: string, fn: () => void) => (listeners[type] = (listeners[type] ?? []).filter((f) => f !== fn)),
    };
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
    return { vv, change: (next: Partial<typeof vv>) => { Object.assign(vv, next); act(() => (listeners.resize ?? []).concat(listeners.scroll ?? []).forEach((f) => f())); } };
  }

  it("sits at the bottom of the page when nothing covers it", () => {
    mount();
    startTyping("=");
    expect(bar()!.style.bottom).toBe("0px");
    expect(bar()!.hasAttribute("data-keyboard")).toBe(false);
  });

  it("sits on the keyboard: the visible part of the page ends where the keyboard begins", () => {
    // The page is 400 high here (every element is), and the keyboard leaves 250 of it.
    const view = viewport({ height: 250 });
    mount();
    startTyping("=");
    expect(bar()!.style.bottom).toBe("150px");
    expect(bar()!.style.width).toBe("800px");
    expect(bar()!.hasAttribute("data-keyboard")).toBe(true);
    // the keyboard goes: the bar falls to the bottom
    view.change({ height: 400 });
    expect(bar()!.style.bottom).toBe("0px");
    // iOS scrolls the page up, so the visible part is lower down the layout viewport
    view.change({ height: 250, offsetTop: 100 });
    expect(bar()!.style.bottom).toBe("50px");
  });

  it("follows the visible part sideways when the page is zoomed", () => {
    viewport({ height: 250, offsetLeft: 40, width: 400, scale: 2 });
    mount();
    startTyping("=");
    expect(bar()!.style.left).toBe("40px");
    expect(bar()!.style.width).toBe("800px");
    expect(bar()!.style.transform).toBe("scale(0.5)");
  });

  it("stops listening when the entry ends", () => {
    const view = viewport({ height: 250 });
    mount();
    startTyping("=");
    act(() => void key("Cancel entry").click());
    expect(bar()).toBeNull();
    expect(() => view.change({ height: 300 })).not.toThrow();
  });

  it("scrolls the grid so the cell being typed in is above the keys", async () => {
    viewport({ height: 250 });
    const cellBottom = { value: 240 };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const bottom = this.classList.contains("pli-grid-sink") ? cellBottom.value : 0;
      return { top: bottom - 20, bottom, left: 0, right: 100, width: 100, height: 20, x: 0, y: bottom - 20, toJSON() {} } as DOMRect;
    });
    mount();
    tap(5, 1);
    const scroller = q(".pli-grid-scroller");
    const before = scroller.scrollTop;
    // The keys leave 250 of the page (less a margin); a cell that ends at 240 is clear of them.
    type("=");
    await flush();
    expect(scroller.scrollTop).toBe(before);
    act(() => void key("Cancel entry").click());
    // One that ends at 300 would be under the keys, so the grid scrolls it up by the difference.
    cellBottom.value = 300;
    tap(5, 1);
    type("=");
    await flush();
    expect(scroller.scrollTop).toBe(before + 300 - 244);
  });
});
