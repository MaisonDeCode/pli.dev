// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MenuBar } from "../src";
import { fitHeight } from "../src/ui/primitives";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** jsdom has no layout, so a panel's height is whatever the test says it is. */
const tall = (height: number): HTMLElement => {
  const el = document.createElement("div");
  Object.defineProperty(el, "offsetHeight", { get: () => height, configurable: true });
  return el;
};

describe("a menu that is taller than the window scrolls", () => {
  it("limits a tall panel to the room it has and lets it scroll", () => {
    const el = tall(600);
    expect(fitHeight(el, 400)).toBe(400);
    expect(el.style.maxHeight).toBe("400px");
    expect(el.style.overflowY).toBe("auto");
  });

  it("leaves a panel that fits alone, so a submenu beside it is not clipped", () => {
    const el = tall(200);
    el.style.maxHeight = "10px";
    el.style.overflowY = "auto";
    expect(fitHeight(el, 400)).toBe(200);
    expect(el.style.maxHeight).toBe("");
    expect(el.style.overflowY).toBe("");
  });

  it("never squeezes a panel down to nothing", () => {
    const el = tall(600);
    expect(fitHeight(el, 10)).toBe(48);
  });
});

describe("submenus", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  it("are fixed to the window, so a menu that scrolls does not cut them off", () => {
    act(() => root.render(<MenuBar menus={[{ label: "Insert", items: [{ label: "Field", items: [{ label: "Name" }, { label: "Date" }] }, { label: "Page break" }] }]} />));
    act(() => host.querySelector<HTMLButtonElement>(".pli-menubar-button")!.click());
    act(() => host.querySelector<HTMLButtonElement>(".pli-menu-item")!.click());
    const sub = host.querySelector<HTMLElement>(".pli-submenu")!;
    expect(sub).not.toBeNull();
    expect(sub.style.position).toBe("fixed");
    expect(sub.textContent).toContain("Name");
  });
});
