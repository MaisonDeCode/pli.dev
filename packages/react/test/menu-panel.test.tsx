// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MenuBar, ColorPanel } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("a menu item that opens your own panel", () => {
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
  });

  it("opens the panel as a submenu, shows the arrow, and the panel can close the menu", () => {
    const picked = vi.fn();
    const menus = [
      {
        label: "Format",
        items: [{ label: "Line color", panel: (close: () => void) => <ColorPanel label="Line color" value={undefined} noneLabel="Automatic" onChange={picked} close={close} /> }, { label: "Other" }],
      },
    ];
    act(() => root.render(<MenuBar menus={menus} />));
    act(() => host.querySelector<HTMLButtonElement>(".pli-menubar-button")!.click());
    const item = host.querySelector<HTMLButtonElement>(".pli-menu-item")!;
    expect(item.getAttribute("aria-haspopup")).toBe("menu");
    expect(item.textContent).toContain("›");
    expect(host.querySelector(".pli-submenu")).toBeNull();
    act(() => item.click());
    expect(host.querySelectorAll(".pli-submenu .pli-swatch").length).toBeGreaterThan(40);
    act(() => host.querySelector<HTMLButtonElement>(".pli-submenu .pli-swatch")!.click());
    expect(picked).toHaveBeenCalledTimes(1);
    expect(typeof picked.mock.calls[0]![0]).toBe("string");
    expect(host.querySelector(".pli-menu-panel")).toBeNull(); // the pick closed the menu
  });

  it("the no-colour button gives null", () => {
    const picked = vi.fn();
    act(() => root.render(<MenuBar menus={[{ label: "Format", items: [{ label: "Colour", panel: (close: () => void) => <ColorPanel label="Colour" value="#ff0000" noneLabel="Automatic" onChange={picked} close={close} /> }] }]} />));
    act(() => host.querySelector<HTMLButtonElement>(".pli-menubar-button")!.click());
    act(() => host.querySelector<HTMLButtonElement>(".pli-menu-item")!.click());
    act(() => host.querySelector<HTMLButtonElement>(".pli-color-none")!.click());
    expect(picked).toHaveBeenCalledWith(null);
  });
});
