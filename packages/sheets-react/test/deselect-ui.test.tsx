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
  // jsdom has no layout: give the grid a size to draw into.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLCanvasElement.prototype.getContext = (() => null) as never; // jsdom can't draw; text is measured by length instead
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// Where things are: row headers are 48 wide and column headers 24 tall; columns 64 wide and rows 20 tall.
const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const colHeaderXY = (col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 12 });
const rowHeaderXY = (row: number) => ({ clientX: 24, clientY: 24 + (row - 1) * 20 + 10 });

function mount(cells: Record<string, string | number> = {}) {
  const session = new SheetSession(createWorkbook("t"), { now: () => 45000 });
  session.setCells("Sheet1", cells);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const nameBox = () => q<HTMLInputElement>(".pli-sheet-namebox").value;
const said = () => q(".pli-grid-announce").textContent ?? "";
const stats = () => q(".pli-sheet-stats").textContent;
const ranges = () => host.querySelectorAll(".pli-grid-range").length;

function pointer(type: string, xy: { clientX: number; clientY: number }, extra: MouseEventInit = {}) {
  act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy, ...extra })));
}
const press = (xy: { clientX: number; clientY: number }, extra: MouseEventInit = {}) => {
  pointer("pointerdown", xy, extra);
  pointer("pointerup", xy, extra);
};
const click = (row: number, col: number, extra: MouseEventInit = {}) => press(cellXY(row, col), extra);
const ctrl = { ctrlKey: true };
const cmd = { metaKey: true };
const key = (k: string, init: KeyboardEventInit = {}) => act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })));
const copyText = () => {
  const dt = new Map<string, string>();
  const copy = new Event("copy", { bubbles: true, cancelable: true });
  Object.defineProperty(copy, "clipboardData", { value: { setData: (k: string, v: string) => void dt.set(k, v), getData: (k: string) => dt.get(k) ?? "" } });
  act(() => void sink().dispatchEvent(copy));
  return dt.get("text/plain");
};

describe("Ctrl+click on a cell that is already selected", () => {
  it("takes it out of the selection, with Ctrl or with Cmd", () => {
    mount({ A1: 1, C3: 3, E5: 5 });
    for (const mod of [ctrl, cmd]) {
      click(1, 1);
      click(3, 3, mod);
      click(5, 5, mod);
      expect(ranges()).toBe(3);
      click(3, 3, mod);
      expect(ranges()).toBe(2);
      expect(stats()).toBe("Sum: 6Average: 3Count: 2");
      expect(said()).toContain("C3 removed from the selection");
    }
  });

  it("moves the active cell to one that is still selected when the active one is taken out", () => {
    mount({ A1: 1, C3: 3, E5: 5 });
    click(1, 1);
    click(3, 3, ctrl);
    click(5, 5, ctrl);
    expect(nameBox()).toBe("E5");
    click(5, 5, ctrl);
    expect(nameBox()).toBe("C3");
    expect(sink().getAttribute("aria-label")).toMatch(/^C3, 3/);
    expect(stats()).toBe("Sum: 4Average: 2Count: 2");
  });

  it("takes one cell out of a larger range and leaves the rest as it was", () => {
    mount({ B2: 1, B3: 2, B4: 3, C2: 4, C3: 5, C4: 6, D2: 7, D3: 8, D4: 9 });
    click(2, 2);
    key("ArrowDown", { shiftKey: true });
    key("ArrowDown", { shiftKey: true });
    key("ArrowRight", { shiftKey: true });
    key("ArrowRight", { shiftKey: true });
    expect(nameBox()).toBe("B2:D4");
    // Ctrl+click on a selected cell in the middle: the range is split around it
    click(3, 3, ctrl);
    expect(ranges()).toBeGreaterThan(1);
    expect(stats()).toBe("Sum: 40Average: 5Count: 8");
    expect(said()).toContain("C3 removed from the selection");
    // the toolbar and Delete follow what is selected now, the cell taken out keeps its value
    const s = mount({ B2: 1, B3: 2, B4: 3, C2: 4, C3: 5, C4: 6, D2: 7, D3: 8, D4: 9 });
    click(2, 2);
    key("ArrowDown", { shiftKey: true });
    key("ArrowDown", { shiftKey: true });
    key("ArrowRight", { shiftKey: true });
    key("ArrowRight", { shiftKey: true });
    click(3, 3, ctrl);
    key("Delete");
    expect(s.cell("Sheet1", "C3")?.v).toBe(5);
    expect(["B2", "B3", "B4", "C2", "C4", "D2", "D3", "D4"].map((a) => s.cell("Sheet1", a)?.v)).toEqual(Array(8).fill(undefined));
  });

  it("copies what is left, and makes it bold, and not the cell taken out", () => {
    const s = mount({ A1: "a", A2: "b", A3: "c" });
    click(1, 1);
    key("ArrowDown", { shiftKey: true });
    key("ArrowDown", { shiftKey: true });
    click(2, 1, ctrl);
    expect(copyText()).toBe("a\nc"); // A1 and A3 line up in a column, and the cell taken out is not in it
    act(() => void q<HTMLButtonElement>('button[aria-label="Bold"]').click());
    expect([1, 2, 3].map((r) => s.cell("Sheet1", `A${r}`)?.s?.bold)).toEqual([true, undefined, true]);
  });

  it("keeps one active cell when it is the only one selected", () => {
    mount({ A1: 1 });
    click(1, 1);
    click(1, 1, ctrl);
    expect(nameBox()).toBe("A1");
    expect(ranges()).toBe(1);
    expect(host.querySelector(".pli-grid-active")).toBeTruthy();
    expect(said()).toContain("A1 stays selected");
    click(1, 1, cmd);
    expect(nameBox()).toBe("A1");
    // and it is still the cell that typing goes into
    const s = mount({ A1: 1 });
    click(1, 1);
    click(1, 1, ctrl);
    key("Delete");
    expect(s.cell("Sheet1", "A1")?.v).toBeUndefined();
  });

  it("is not an undo step", () => {
    const s = mount();
    act(() => void s.setCells("Sheet1", { A1: 1, C3: 3 }));
    click(1, 1);
    click(3, 3, ctrl);
    click(3, 3, ctrl);
    click(1, 1, ctrl);
    // the only thing to undo is the edit
    act(() => void s.undo());
    expect(s.cell("Sheet1", "A1")?.v).toBeUndefined();
  });

  it("takes out everything a drag covers when it starts on a cell that is selected, and a plain click still selects just the one", () => {
    mount({ A1: 1, A2: 2, A3: 3, C1: 4 });
    click(1, 1);
    key("ArrowDown", { shiftKey: true });
    key("ArrowDown", { shiftKey: true });
    // the press is on A2, which is selected, and the drag runs on to C2: what it covers of the selection (A2) comes out
    pointer("pointerdown", cellXY(2, 1), ctrl);
    pointer("pointermove", cellXY(2, 3), ctrl);
    pointer("pointerup", cellXY(2, 3), ctrl);
    expect(ranges()).toBe(2);
    expect(said()).toContain("A2:C2 removed from the selection");
    expect(stats()).toBe("Sum: 4Average: 2Count: 2");
    click(2, 2);
    expect(ranges()).toBe(1);
    expect(nameBox()).toBe("B2");
  });

  it("takes a block out of a bigger selection by dragging over it with Ctrl or Cmd", () => {
    mount({ A1: 1, B1: 2, C1: 3, A2: 4, B2: 5, C2: 6, A3: 7, B3: 8, C3: 9, A4: 10, B4: 11, C4: 12 });
    click(1, 1);
    pointer("pointerdown", cellXY(1, 1));
    pointer("pointermove", cellXY(4, 3));
    pointer("pointerup", cellXY(4, 3));
    expect(stats()).toBe("Sum: 78Average: 6.5Count: 12");
    for (const mod of [ctrl, cmd]) {
      // from B2 to C3
      pointer("pointerdown", cellXY(2, 2), mod);
      pointer("pointermove", cellXY(3, 3), mod);
      pointer("pointerup", cellXY(3, 3), mod);
      expect(said()).toContain("B2:C3 removed from the selection");
      expect(stats()).toBe("Sum: 50Average: 6.25Count: 8");
      // put it back with a plain drag started outside the hole, to run the loop again from the same place
      click(1, 1);
      pointer("pointerdown", cellXY(1, 1));
      pointer("pointermove", cellXY(4, 3));
      pointer("pointerup", cellXY(4, 3));
    }
  });

  it("takes rows and columns out by dragging across their headings", () => {
    mount({ A1: 1, B1: 2, C1: 3, A2: 4, B2: 5, C2: 6, A3: 7, B3: 8, C3: 9, A4: 10, B4: 11, C4: 12 });
    pointer("pointerdown", rowHeaderXY(1));
    pointer("pointermove", rowHeaderXY(4));
    pointer("pointerup", rowHeaderXY(4));
    expect(stats()).toBe("Sum: 78Average: 6.5Count: 12");
    pointer("pointerdown", rowHeaderXY(2), ctrl);
    pointer("pointermove", rowHeaderXY(3), ctrl);
    pointer("pointerup", rowHeaderXY(3), ctrl);
    expect(said()).toContain("Rows 2 to 3 removed from the selection");
    expect(stats()).toBe("Sum: 39Average: 6.5Count: 6");
    pointer("pointerdown", colHeaderXY(1));
    pointer("pointermove", colHeaderXY(3));
    pointer("pointerup", colHeaderXY(3));
    pointer("pointerdown", colHeaderXY(2), cmd);
    pointer("pointermove", colHeaderXY(3), cmd);
    pointer("pointerup", colHeaderXY(3), cmd);
    expect(said()).toContain("Columns B to C removed from the selection");
    expect(stats()).toBe("Sum: 22Average: 5.5Count: 4");
  });

  it("keeps the last cell when a drag would take out everything", () => {
    mount({ A1: 1, A2: 2 });
    click(1, 1);
    key("ArrowDown", { shiftKey: true });
    pointer("pointerdown", cellXY(1, 1), ctrl);
    pointer("pointermove", cellXY(2, 1), ctrl);
    pointer("pointerup", cellXY(2, 1), ctrl);
    expect(said()).toContain("stays selected");
    expect(nameBox()).toBe("A1:A2");
  });

  it("adds a cell that is not selected as it always did, then takes it out on the next click", () => {
    mount({ A1: 1, C3: 3 });
    click(1, 1);
    click(3, 3, ctrl);
    expect(ranges()).toBe(2);
    click(3, 3, ctrl);
    expect(ranges()).toBe(1);
    expect(nameBox()).toBe("A1");
    click(3, 3, ctrl);
    expect(ranges()).toBe(2);
  });
});

describe("Ctrl+click on a row or column heading that is selected", () => {
  it("takes a row out of the rows selected", () => {
    mount({ A1: 1, A2: 2, A3: 3, A4: 4 });
    press(rowHeaderXY(1));
    press(rowHeaderXY(3), ctrl);
    press(rowHeaderXY(4), ctrl);
    expect(stats()).toBe("Sum: 8Average: 2.666667Count: 3");
    press(rowHeaderXY(3), ctrl);
    expect(stats()).toBe("Sum: 5Average: 2.5Count: 2");
    expect(said()).toContain("Row 3 removed from the selection");
    expect(ranges()).toBe(2);
    // the active cell is on a row that is still selected
    expect(nameBox()).toBe("4:4");
  });

  it("takes a column out of the columns selected", () => {
    mount({ A1: 1, B1: 2, C1: 3, D1: 4 });
    press(colHeaderXY(1));
    press(colHeaderXY(3), cmd);
    press(colHeaderXY(4), cmd);
    press(colHeaderXY(3), cmd);
    expect(stats()).toBe("Sum: 5Average: 2.5Count: 2");
    expect(said()).toContain("Column C removed from the selection");
    press(colHeaderXY(4), cmd);
    expect(nameBox()).toBe("A:A");
    expect(stats()).toBe("Sum: 1Average: 1Count: 1");
  });

  it("takes a row out of a run of rows picked by dragging", () => {
    mount({ A1: 1, A2: 2, A3: 3, A4: 4, A5: 5 });
    pointer("pointerdown", rowHeaderXY(1));
    pointer("pointermove", rowHeaderXY(4));
    pointer("pointerup", rowHeaderXY(4));
    expect(nameBox()).toBe("1:4");
    press(rowHeaderXY(2), ctrl);
    expect(stats()).toBe("Sum: 8Average: 2.666667Count: 3");
    expect(said()).toContain("Row 2 removed");
  });

  it("takes a column out of a run of columns, and leaves the cells beside it alone", () => {
    const s = mount({ A1: 1, B1: 2, C1: 3, D1: 4 });
    pointer("pointerdown", colHeaderXY(1));
    pointer("pointermove", colHeaderXY(3));
    pointer("pointerup", colHeaderXY(3));
    press(colHeaderXY(2), ctrl);
    key("Delete");
    expect([s.cell("Sheet1", "A1")?.v, s.cell("Sheet1", "B1")?.v, s.cell("Sheet1", "C1")?.v, s.cell("Sheet1", "D1")?.v]).toEqual([undefined, 2, undefined, 4]);
  });

  it("adds a row that is not selected, and a row that is only partly selected", () => {
    mount({ A1: 1, B2: 2 });
    click(1, 1);
    press(rowHeaderXY(1), ctrl); // row 1 has only A1 selected: this adds the whole row
    expect(said()).not.toContain("removed");
    expect(stats()).toBe("Sum: 1Average: 1Count: 1");
    press(rowHeaderXY(2), ctrl);
    expect(stats()).toBe("Sum: 3Average: 1.5Count: 2");
  });

  it("keeps the row when it is the only one selected", () => {
    mount({ A1: 1 });
    press(rowHeaderXY(1));
    press(rowHeaderXY(1), ctrl);
    expect(nameBox()).toBe("1:1");
    expect(said()).toContain("Row 1 stays selected");
    press(colHeaderXY(2));
    press(colHeaderXY(2), cmd);
    expect(nameBox()).toBe("B:B");
  });
});

describe("merged cells", () => {
  it("Ctrl+click on a merged cell that is selected takes the whole merge out", () => {
    const s = mount({ A1: 1, D4: 4 });
    act(() => void s.mergeCells("Sheet1", "A1:B1"));
    click(1, 2); // a click on a merged cell selects the merge
    expect(nameBox()).toBe("A1:B1");
    click(4, 4, ctrl);
    click(1, 1, ctrl);
    expect(nameBox()).toBe("D4");
    expect(ranges()).toBe(1);
    expect(said()).toContain("A1:B1 removed from the selection");
  });
});

describe("a cell taken out of whole rows or columns", () => {
  it("Ctrl+click on a cell in a selected row takes just that cell out", () => {
    mount({ A2: 1, B2: 2, C2: 3 });
    press(rowHeaderXY(2));
    click(2, 2, ctrl);
    expect(stats()).toBe("Sum: 4Average: 2Count: 2");
  });
});

describe("Ctrl or Cmd on a header that a block of cells runs through", () => {
  const drag = (from: { clientX: number; clientY: number }, to: { clientX: number; clientY: number }, extra: MouseEventInit = {}) => {
    pointer("pointerdown", from, extra);
    pointer("pointermove", to, extra);
    pointer("pointerup", to, extra);
  };
  const block = () => drag(cellXY(19, 7), cellXY(35, 1));

  it("takes that row out of the block", () => {
    mount();
    block();
    expect(nameBox()).toBe("A19:G35");
    press(rowHeaderXY(19), cmd);
    expect(nameBox()).toBe("A20:G35");
    expect(ranges()).toBe(1);
    expect(said()).toBe("Row 19 removed from the selection.");
  });

  it("takes out the rows dragged over on the headers", () => {
    mount();
    block();
    drag(rowHeaderXY(19), rowHeaderXY(21), cmd);
    expect(nameBox()).toBe("A22:G35");
    expect(said()).toBe("Rows 19 to 21 removed from the selection.");
  });

  it("takes out the first row when its cells are dragged over", () => {
    mount();
    block();
    drag(cellXY(19, 1), cellXY(19, 7), cmd);
    expect(nameBox()).toBe("A20:G35");
    expect(ranges()).toBe(1);
  });

  it("takes that column out of the block", () => {
    mount();
    drag(cellXY(1, 1), cellXY(5, 4));
    press(colHeaderXY(1), ctrl);
    expect(nameBox()).toBe("B1:D5");
    expect(said()).toBe("Column A removed from the selection.");
  });

  it("still adds a row to a single cell or a single row of cells", () => {
    mount();
    press(cellXY(3, 2));
    press(rowHeaderXY(3), cmd);
    expect(ranges()).toBe(2);
    press(cellXY(5, 1));
    drag(cellXY(5, 1), cellXY(5, 3));
    press(rowHeaderXY(5), cmd);
    expect(ranges()).toBe(2);
  });

  it("still adds a row that crosses selected columns", () => {
    mount();
    drag(colHeaderXY(2), colHeaderXY(3));
    press(rowHeaderXY(4), cmd);
    expect(ranges()).toBe(2);
    expect(said()).not.toContain("removed");
  });
});
