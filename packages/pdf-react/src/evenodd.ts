/**
 * Keeping pdf.js's even-odd rule to the shape that asked for it.
 *
 * A PDF fills a shape by one of two rules, and says which for each shape. pdf.js notes "even-odd" in a flag and clears it
 * when it paints. A shape that is wholly outside the page or the clip is not painted, so the flag stays up, and the next
 * shape that is painted is filled by even-odd although the file asked for the other rule. Wherever that shape crosses
 * itself it gets holes: pen strokes (signatures, handwritten notes saved by drawing apps) lose their round ends and loops.
 *
 * The flag belongs to the object that draws, so lowering it before each operation is enough: an even-odd operation raises
 * it again itself. The object is not part of pdf.js's public API; if a version of pdf.js keeps it elsewhere, nothing is
 * done and the page is drawn as pdf.js draws it. `test/evenodd.test.ts` fails when that happens.
 */

interface RenderTaskInside {
  _internalRenderTask?: { gfx?: { pendingEOFill?: boolean } | null } | null;
}

/** Call before each operation of `task` (from its `operationsFilter`). */
export function forgetEvenOdd(task: unknown): void {
  const gfx = (task as RenderTaskInside | undefined)?._internalRenderTask?.gfx;
  if (gfx?.pendingEOFill) gfx.pendingEOFill = false;
}
