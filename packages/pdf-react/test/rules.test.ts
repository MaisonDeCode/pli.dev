// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfjsRenderer } from "../src/pdfjs";
import { rectsOfPath, snapRule } from "../src/rules";
import { buildPdf } from "./pdfbuild";

describe("rectsOfPath", () => {
  // pdf.js's path numbers: 0 moveTo, 1 lineTo, 2 curveTo, 4 closePath.
  const rect = (x: number, y: number, w: number, h: number) => [0, x, y, 1, x + w, y, 1, x + w, y + h, 1, x, y + h, 4];

  it("reads one rectangle, or several that stand apart", () => {
    expect(rectsOfPath(rect(1, 2, 10, 0.5))).toEqual([[1, 2, 11, 2.5]]);
    expect(rectsOfPath([...rect(0, 0, 10, 1), ...rect(0, 5, 10, 1)])).toEqual([
      [0, 0, 10, 1],
      [0, 5, 10, 6],
    ]);
  });

  it("takes a rectangle that is closed with a line back to its start", () => {
    expect(rectsOfPath([0, 0, 0, 1, 0, 4, 1, 1, 4, 1, 1, 0, 1, 0, 0])).toEqual([[0, 0, 1, 4]]);
  });

  it("leaves alone curves, slanted shapes, triangles and rectangles with holes", () => {
    expect(rectsOfPath([0, 0, 0, 2, 1, 1, 2, 2, 3, 3, 4])).toBeNull();
    expect(rectsOfPath([0, 0, 0, 1, 10, 1, 1, 10, 2, 1, 0, 1, 4])).toBeNull();
    expect(rectsOfPath([0, 0, 0, 1, 10, 0, 1, 5, 5, 4])).toBeNull();
    expect(rectsOfPath([...rect(0, 0, 10, 10), ...rect(2, 2, 6, 6)])).toBeNull();
    expect(rectsOfPath([])).toBeNull();
  });
});

describe("snapRule", () => {
  it("gives a thin rectangle whole pixels, at least one", () => {
    expect(snapRule([10, 20.3, 50, 20.95], 2)).toEqual([10, 20, 50, 21]);
    expect(snapRule([10, 20.4, 50, 20.6], 2)).toEqual([10, 20, 50, 21]);
    expect(snapRule([404.94, 10, 408.31, 60], 5)).toEqual([405, 10, 408, 60]);
  });

  it("stretches its length over every pixel it touched, so touching rules meet", () => {
    const across = snapRule([10.5, 30, 100.3, 30.7], 2)!;
    const down = snapRule([100.3, 10, 101.6, 60], 2)!;
    expect(across[0]).toBe(10);
    expect(across[2]).toBe(101);
    expect(down[0]).toBeLessThanOrEqual(across[2]);
  });

  it("is not for thick shapes, small squares or nothing at all", () => {
    expect(snapRule([0, 0, 100, 3], 2)).toBeNull();
    expect(snapRule([0, 0, 1, 1], 2)).toBeNull();
    expect(snapRule([0, 0, 100, 0], 2)).toBeNull();
  });
});

describe("pdfjsRenderer and table rules", () => {
  const grey: [number, number, number] = [0.247, 0.247, 0.247];
  // A grey rule that ends exactly where a black one starts, and a thick bar.
  const bytes = buildPdf([
    {
      width: 200,
      height: 100,
      rects: [
        { x: 20, y: 49.9, w: 80.3, h: 0.48, rgb: grey },
        { x: 100.3, y: 30, w: 0.96, h: 40, rgb: [0, 0, 0] },
        { x: 20.3, y: 10.3, w: 60.4, h: 8.4, rgb: [0, 0, 0] },
      ],
    },
  ]);
  // The same pdf.js without its table of operation numbers draws as pdf.js does on its own.
  const stock = { getDocument: pdfjs.getDocument, GlobalWorkerOptions: pdfjs.GlobalWorkerOptions, AnnotationMode: pdfjs.AnnotationMode };

  async function draw(module: unknown, scale: number, rotation = 0) {
    const doc = await pdfjsRenderer({ pdfjs: module as never }).open(bytes);
    const canvas = createCanvas(1, 1);
    await (await doc.page(0)).render({ canvas: canvas as unknown as HTMLCanvasElement, scale, rotation });
    const ctx = canvas.getContext("2d");
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const at = (x: number, y: number) => data[(y * canvas.width + x) * 4]!;
    await doc.destroy();
    return { canvas, ctx, at };
  }
  const column = (at: (x: number, y: number) => number, x: number, from: number, to: number) => Array.from({ length: to - from }, (_, i) => at(x, from + i)).filter((v) => v < 250);
  const row = (at: (x: number, y: number) => number, y: number, from: number, to: number) => Array.from({ length: to - from }, (_, i) => at(from + i, y)).filter((v) => v < 250);

  it.each([1, 1.3333, 2.6667, 3.5114])("paints rules solid, in whole pixels, with the corner closed (scale %s)", async (scale) => {
    const { at } = await draw(pdfjs, scale);
    const x = Math.round(50 * scale);
    const across = column(at, x, Math.round(45 * scale), Math.round(55 * scale));
    // Every pixel of the grey rule is the file's grey: none is a lighter anti-aliased one.
    expect(across.length).toBe(Math.max(1, Math.round(0.48 * scale)));
    for (const v of across) expect(Math.abs(v - 63)).toBeLessThanOrEqual(1);
    // Along the rule, from its start right through the black one, there is no light pixel.
    const y = Array.from({ length: Math.ceil(6 * scale) }, (_, i) => Math.floor(47 * scale) + i).find((p) => at(x, p) < 100)!;
    for (let p = Math.round(30 * scale); p < Math.round(101 * scale); p++) expect(at(p, y)).toBeLessThanOrEqual(64);
    // The black rule is black and whole pixels wide.
    const down = row(at, Math.round(40 * scale), Math.round(96 * scale), Math.round(106 * scale));
    expect(down.length).toBe(Math.max(1, Math.round(0.96 * scale)));
    for (const v of down) expect(v).toBe(0);
  });

  it("does the same on a turned page", async () => {
    const { at } = await draw(pdfjs, 1.3333, 90);
    // Turned a quarter, the grey rule runs down the picture.
    const widths = row(at, Math.round(50 * 1.3333), Math.round(45 * 1.3333), Math.round(55 * 1.3333));
    expect(widths.length).toBe(1);
    expect(Math.abs(widths[0]! - 63)).toBeLessThanOrEqual(1);
  });

  it("is what makes the difference: pdf.js alone anti-aliases them", async () => {
    const { at } = await draw(stock, 1.3333);
    const across = column(at, Math.round(50 * 1.3333), Math.round(45 * 1.3333), Math.round(55 * 1.3333));
    expect(across.some((v) => v > 70)).toBe(true);
  });

  it("leaves thick shapes exactly as pdf.js draws them", async () => {
    const mine = await draw(pdfjs, 1.3333);
    const theirs = await draw(stock, 1.3333);
    const area = (d: typeof mine) => [...d.ctx.getImageData(20, Math.floor(78 * 1.3333), 100, 20).data];
    expect(area(mine)).toEqual(area(theirs));
  });

  it("gives the canvas its own fill back", async () => {
    const { ctx } = await draw(pdfjs, 1.3333);
    expect(Object.prototype.hasOwnProperty.call(ctx, "fill")).toBe(false);
  });
});
