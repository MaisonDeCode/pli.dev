// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfjsRenderer } from "../src/pdfjs";
import { buildPdf } from "./pdfbuild";

// Two squares that overlap, both going the same way round: filled by the ordinary (nonzero) rule the overlap is black, by
// even-odd it is a hole. A pen stroke that crosses itself is the same thing.
const overlap = (y: number) => `20 ${y} m 60 ${y} l 60 ${y + 40} l 20 ${y + 40} l h 40 ${y} m 80 ${y} l 80 ${y + 40} l 40 ${y + 40} l h`;
// An even-odd shape below the page, so nothing of it is painted.
const offPage = "10 -80 m 40 -80 l 40 -50 l 10 -50 l h";

/** The grey level in the middle of the overlap, and in the part only the first square covers. */
async function draw(content: string, how: "pli" | "pdfjs") {
  const bytes = buildPdf([{ width: 100, height: 100, content }]);
  const canvas = createCanvas(100, 100);
  if (how === "pli") {
    const doc = await pdfjsRenderer({ pdfjs: pdfjs as never }).open(bytes);
    await (await doc.page(0)).render({ canvas: canvas as unknown as HTMLCanvasElement, scale: 1, rotation: 0 });
    await doc.destroy();
  } else {
    const task = pdfjs.getDocument({ data: bytes, verbosity: 0 });
    const page = await (await task.promise).getPage(1);
    await page.render({ canvas: canvas as never, viewport: page.getViewport({ scale: 1 }) }).promise;
    await task.destroy();
  }
  const ctx = canvas.getContext("2d");
  const at = (x: number, y: number) => ctx.getImageData(x, 100 - y, 1, 1).data[0]!;
  return { middle: at(50, 50), side: at(30, 50) };
}

describe("fill rules after an even-odd shape that is not painted", () => {
  const cases: [string, string][] = [
    ["off the page", `0 g ${offPage} f* ${overlap(30)} f`],
    ["clipped away", `0 g q 0 0 100 100 re W n ${offPage} f* Q ${overlap(30)} f`],
    ["filled and stroked", `0 g ${offPage} B* ${overlap(30)} f`],
    ["several of them", `0 g ${offPage} f* ${offPage} f* ${offPage} f ${overlap(30)} f`],
  ];

  it.each(cases)("fills the next shape as the file says (%s)", async (_, content) => {
    expect(await draw(content, "pli")).toEqual({ middle: 0, side: 0 });
  });

  it("is what makes the difference: pdf.js alone leaves a hole", async () => {
    // When this fails, pdf.js has fixed it and `evenodd.ts` can go.
    expect(await draw(`0 g ${offPage} f* ${overlap(30)} f`, "pdfjs")).toEqual({ middle: 255, side: 0 });
  });

  it("still gives an even-odd shape its holes", async () => {
    expect(await draw(`0 g ${overlap(30)} f*`, "pli")).toEqual({ middle: 255, side: 0 });
    expect(await draw(`0 g ${offPage} f* ${overlap(30)} f*`, "pli")).toEqual({ middle: 255, side: 0 });
  });
});
