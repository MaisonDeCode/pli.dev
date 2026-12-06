// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { PliSheet } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const pointer = (type: string, xy: { clientX: number; clientY: number }, extra: MouseEventInit = {}) =>
  act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy, ...extra })));
const click = (row: number, col: number, extra: MouseEventInit = {}) => (pointer("pointerdown", cellXY(row, col), extra), pointer("pointerup", cellXY(row, col), extra));
const goTo = (address: string) => {
  const box = q<HTMLInputElement>("[aria-label='Name box']");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, address);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
};
const paste = (text: string, html = "") =>
  act(() => {
    const e = new Event("paste", { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
    e.clipboardData = { getData: (t: string) => (t === "text/html" ? html : t === "text/plain" ? text : ""), files: [] };
    sink().dispatchEvent(e);
  });
const copyOut = () => {
  const clip: Record<string, string> = {};
  const e = new Event("copy", { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
  e.clipboardData = { setData: (t: string, v: string) => (clip[t] = v) };
  act(() => void sink().dispatchEvent(e));
  return clip;
};
const pasteCopy = (clip: Record<string, string>) => paste(clip["text/plain"]!, clip["text/html"]);

function mount(cells: Record<string, string | number> = {}) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]));
  session.setCells("Sheet1", cells);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}
const col = (s: SheetSession, letter: string, rows: number[]) => rows.map((r) => s.value("Sheet1", `${letter}${r}`));

describe("pasting into a bigger selection", () => {
  it("fills every selected cell with one copied cell", () => {
    const s = mount({ A1: 7 });
    goTo("A1");
    const clip = copyOut();
    goTo("C1:C6");
    pasteCopy(clip);
    expect(col(s, "C", [1, 2, 3, 4, 5, 6, 7])).toEqual([7, 7, 7, 7, 7, 7, null]);
  });

  it("repeats a copy of four cells over six, the last two taking the first two again", () => {
    const s = mount({ A1: 1, A2: 2, A3: 3, A4: 4 });
    goTo("A1:A4");
    const clip = copyOut();
    goTo("C1:C6");
    pasteCopy(clip);
    expect(col(s, "C", [1, 2, 3, 4, 5, 6, 7])).toEqual([1, 2, 3, 4, 1, 2, null]);
  });

  it("repeats a block across rows and columns", () => {
    const s = mount({ A1: 1, B1: 2, A2: 3, B2: 4 });
    goTo("A1:B2");
    const clip = copyOut();
    goTo("D1:G4");
    pasteCopy(clip);
    expect(col(s, "D", [1, 2, 3, 4])).toEqual([1, 3, 1, 3]);
    expect(col(s, "E", [1, 2, 3, 4])).toEqual([2, 4, 2, 4]);
    expect(col(s, "F", [1, 2, 3, 4])).toEqual([1, 3, 1, 3]);
    expect(col(s, "G", [1, 2, 3, 4])).toEqual([2, 4, 2, 4]);
  });

  it("pastes the whole copy when the selection is smaller than it", () => {
    const s = mount({ A1: 1, A2: 2, A3: 3 });
    goTo("A1:A3");
    const clip = copyOut();
    goTo("C1:C2");
    pasteCopy(clip);
    expect(col(s, "C", [1, 2, 3, 4])).toEqual([1, 2, 3, null]);
  });

  it("is one undo step, keeps the selection and keeps formulas pointing the way they were copied", () => {
    const s = mount({ A1: 1, B1: "=A1+1" });
    goTo("B1");
    const clip = copyOut();
    goTo("B3:B5");
    pasteCopy(clip);
    expect(col(s, "B", [3, 4, 5])).toEqual([1, 1, 1]);
    expect(s.cell("Sheet1", "B4")?.f).toBe("A4+1");
    expect(q<HTMLInputElement>("[aria-label='Name box']").value).toBe("B3:B5");
    s.undo();
    expect(col(s, "B", [3, 4, 5])).toEqual([null, null, null]);
  });

  it("pastes into every range picked with Ctrl or Cmd", () => {
    const s = mount({ A1: 9 });
    goTo("A1");
    const clip = copyOut();
    click(3, 3);
    click(5, 5, { ctrlKey: true });
    pasteCopy(clip);
    expect([s.value("Sheet1", "C3"), s.value("Sheet1", "E5"), s.value("Sheet1", "C5")]).toEqual([9, 9, null]);
  });

  it("fills a selection with a single value copied from another program", () => {
    const s = mount();
    goTo("B2:B5");
    paste("hello");
    expect(col(s, "B", [1, 2, 3, 4, 5, 6])).toEqual([null, "hello", "hello", "hello", "hello", null]);
  });

  it("repeats whole copies of a block from another program, and no part of one", () => {
    const s = mount();
    goTo("B1:B5");
    paste("a\nb");
    expect(col(s, "B", [1, 2, 3, 4, 5, 6])).toEqual(["a", "b", "a", "b", null, null]);
  });
});
