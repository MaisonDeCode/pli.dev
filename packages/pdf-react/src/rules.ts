/**
 * Table rules on whole pixels.
 *
 * Many PDF producers (macOS Quartz, Word, Excel) draw the lines of a table as thin filled rectangles, not as strokes. pdf.js
 * widens a hairline stroke to a screen pixel but leaves a fill at its exact size, so a rule is anti-aliased into a grey
 * smear, and where two rules only touch (one ends where the other starts, nothing overlaps) a light notch shows at the
 * corner. Chrome's own viewer paints such rectangles on whole pixels; so does this.
 *
 * It works through two things pdf.js offers a caller: `operationsFilter`, which is asked about every operation just before
 * it is drawn, and the canvas context we hand it. The filter notes when the operation about to run is a fill made of nothing
 * but rectangles, and the context's `fill` then paints the thin ones snapped to the pixel grid. The paint order, clip,
 * colour and opacity are those of the file. Everything else (strokes, curves, images, text, skewed or turned-at-an-angle
 * drawing, patterns) is drawn by pdf.js as before, and so are rectangles inside transparency groups, which pdf.js draws on
 * canvases of its own.
 */

/** A rectangle: left, top, right, bottom. */
export type Rect = [number, number, number, number];

/** The thickest a filled rectangle can be, in points, and still be taken for a rule. */
export const RULE_MAX_POINTS = 1.25;
/** How many times longer than it is thick a rule is, at least: dots and dashes are left as they are. */
const RULE_MIN_ASPECT = 3;
const EPS = 1e-3;

// pdf.js's `DrawOPS`: how the parts of a path are numbered in an operator list.
const MOVE = 0;
const LINE = 1;
const CLOSE = 4;

/**
 * The rectangles a path is made of, or null when it holds anything else, or rectangles that overlap (a frame made of one
 * rectangle inside another has a hole in it, which painting them one by one would fill).
 */
export function rectsOfPath(data: ArrayLike<number>): Rect[] | null {
  const rects: Rect[] = [];
  let i = 0;
  while (i < data.length) {
    if (data[i] !== MOVE) return null;
    const xs = [data[i + 1]!];
    const ys = [data[i + 2]!];
    i += 3;
    while (data[i] === LINE) {
      xs.push(data[i + 1]!);
      ys.push(data[i + 2]!);
      i += 3;
    }
    if (data[i] === CLOSE) i++;
    // Some producers go back to the start with a line of its own.
    if (xs.length === 5 && Math.abs(xs[4]! - xs[0]!) < EPS && Math.abs(ys[4]! - ys[0]!) < EPS) {
      xs.pop();
      ys.pop();
    }
    if (xs.length !== 4) return null;
    const flat = (k: number) => Math.abs(ys[k]! - ys[(k + 1) % 4]!) < EPS;
    const upright = (k: number) => Math.abs(xs[k]! - xs[(k + 1) % 4]!) < EPS;
    if (!((flat(0) && upright(1) && flat(2) && upright(3)) || (upright(0) && flat(1) && upright(2) && flat(3)))) return null;
    const rect: Rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (rects.some((r) => rect[0] < r[2] - EPS && r[0] < rect[2] - EPS && rect[1] < r[3] - EPS && r[1] < rect[3] - EPS)) return null;
    rects.push(rect);
  }
  return rects.length ? rects : null;
}

/**
 * A rectangle in canvas pixels, painted on whole pixels if it is a rule (no thicker than `maxThickness` pixels): its
 * thickness becomes a whole number of pixels, at least one, centred where it was, and its length takes in every pixel it
 * touched, so that a rule ending where another begins leaves nothing between them. Null when it is not a rule.
 */
export function snapRule([x0, y0, x1, y1]: Rect, maxThickness: number): Rect | null {
  const w = x1 - x0;
  const h = y1 - y0;
  const thickness = Math.min(w, h);
  if (!(thickness > 0) || thickness > maxThickness + EPS || Math.max(w, h) < thickness * RULE_MIN_ASPECT) return null;
  const px = Math.max(1, Math.round(thickness));
  if (w >= h) {
    const top = Math.round((y0 + y1 - px) / 2);
    return [Math.floor(x0 + EPS), top, Math.ceil(x1 - EPS), top + px];
  }
  const left = Math.round((x0 + x1 - px) / 2);
  return [left, Math.floor(y0 + EPS), left + px, Math.ceil(y1 - EPS)];
}

/** The numbers pdf.js gives the operations this needs (its `OPS`). */
export interface RuleOps {
  constructPath: number;
  fill: number;
  eoFill: number;
}

interface OperatorList {
  fnArray: ArrayLike<number>;
  argsArray: ArrayLike<unknown>;
}

export interface RuleSnapper {
  /** For pdf.js's `operationsFilter`. Every operation is still drawn. */
  filter(index: number, list: OperatorList): boolean;
  /** Give the context its own `fill` back. */
  restore(): void;
}

/**
 * Paint the rules of one render on whole pixels. `pixelsPerPoint` is the scale of the picture. Returns undefined when the
 * context or the pdf.js build cannot be worked with, and the page is then drawn as pdf.js draws it.
 */
export function snapRules(ctx: CanvasRenderingContext2D, pixelsPerPoint: number, ops: Partial<RuleOps> | undefined): RuleSnapper | undefined {
  const { constructPath, fill, eoFill } = ops ?? {};
  if (constructPath === undefined || fill === undefined || eoFill === undefined) return undefined;
  if (typeof ctx.fill !== "function" || typeof ctx.getTransform !== "function" || typeof Path2D === "undefined") return undefined;
  const own = Object.getOwnPropertyDescriptor(ctx, "fill");
  const draw = ctx.fill;
  const maxThickness = RULE_MAX_POINTS * pixelsPerPoint;
  let pending: Rect[] | null = null;

  /** The pending rectangles as a path in canvas pixels, if at least one of them is a rule. */
  const snapped = (rects: Rect[]): Path2D | null => {
    if (typeof ctx.fillStyle !== "string") return null; // a pattern or gradient is placed by the transform we would replace
    const m = ctx.getTransform();
    const square = (Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9) || (Math.abs(m.a) < 1e-9 && Math.abs(m.d) < 1e-9);
    if (!square) return null;
    let rules = 0;
    const path = new Path2D();
    for (const [x0, y0, x1, y1] of rects) {
      const ax = m.a * x0 + m.c * y0 + m.e;
      const ay = m.b * x0 + m.d * y0 + m.f;
      const bx = m.a * x1 + m.c * y1 + m.e;
      const by = m.b * x1 + m.d * y1 + m.f;
      const there: Rect = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
      const rule = snapRule(there, maxThickness);
      if (rule) rules++;
      const [l, t, r, b] = rule ?? there;
      path.rect(l, t, r - l, b - t);
    }
    return rules ? path : null;
  };

  ctx.fill = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
    const rects = pending;
    pending = null;
    const path = rects && args[0] instanceof Path2D ? snapped(rects) : null;
    if (!path) return (draw as (...a: unknown[]) => void).apply(this, args);
    this.save();
    this.setTransform(1, 0, 0, 1, 0, 0);
    (draw as (p: Path2D) => void).call(this, path);
    this.restore();
  } as CanvasRenderingContext2D["fill"];

  return {
    filter(index, list) {
      pending = null;
      if (list.fnArray[index] === constructPath) {
        const [op, data, minMax] = (list.argsArray[index] ?? []) as [number?, ArrayLike<unknown>?, unknown?];
        const parts = data?.[0] as ArrayLike<number> | undefined;
        if ((op === fill || op === eoFill) && minMax && parts && typeof parts.length === "number") pending = rectsOfPath(parts);
      }
      return true;
    },
    restore() {
      pending = null;
      if (own) Object.defineProperty(ctx, "fill", own);
      else delete (ctx as { fill?: unknown }).fill;
    },
  };
}
