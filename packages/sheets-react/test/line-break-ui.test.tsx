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
});

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const pointer = (type: string, xy: { clientX: number; clientY: number }) => act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy })));
const click = (row: number, col: number) => (pointer("pointerdown", cellXY(row, col)), pointer("pointerup", cellXY(row, col)));
const key = (k: string, init: KeyboardEventInit = {}) => act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })));
const type = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(sink(), text);
    sink().dispatchEvent(new Event("input", { bubbles: true }));
  });

function mount() {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]));
  act(() => root.render(<PliSheet session={session} />));
  return session;
}
const cellOf = (session: SheetSession, address: string) => session.state.sheets[0]!.cells[address];

describe("Alt+Enter in a cell", () => {
  it("keeps the new line and turns on Wrap text, so the cell still shows two lines after Tab", () => {
    const session = mount();
    click(2, 2);
    type("first");
    key("Enter", { altKey: true });
    expect(sink().value).toBe("first\n");
    type("first\nsecond");
    key("Tab");
    const cell = cellOf(session, "B2")!;
    expect(session.display("Sheet1", "B2").text).toBe("first\nsecond");
    expect(cell.s?.wrap).toBe(true);
  });

  it("is one undo step: undo takes the text and the wrapping away together", () => {
    const session = mount();
    click(2, 2);
    type("a\nb");
    key("Enter");
    expect(cellOf(session, "B2")?.s?.wrap).toBe(true);
    session.undo();
    expect(cellOf(session, "B2")?.v ?? "").toBe("");
    expect(cellOf(session, "B2")?.s?.wrap).toBeUndefined();
  });

  it("leaves a cell alone that was set to not wrap, and a formula", () => {
    const session = mount();
    session.setStyle("Sheet1", "B2", { wrap: false });
    click(2, 2);
    type("a\nb");
    key("Enter");
    expect(cellOf(session, "B2")?.s?.wrap).toBeFalsy();
    click(3, 2);
    type('="a"&CHAR(10)&"b"');
    key("Enter");
    expect(cellOf(session, "B3")?.s?.wrap).toBeUndefined();
  });

  it("does not turn wrapping on for text without a line break", () => {
    const session = mount();
    click(2, 2);
    type("plain");
    key("Enter");
    expect(cellOf(session, "B2")?.s?.wrap).toBeUndefined();
  });
});
