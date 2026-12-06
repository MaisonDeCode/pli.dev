import { cellAddress } from "./address";

/**
 * What the quick-action bar above a phone's keyboard does to the text of a cell being typed. The bar lives in the React
 * package; the plain text work is here so it can be tested, and so another front end can use it.
 */

/** The symbols that are slow to reach on a phone keyboard, in the order the bar shows them. */
export const QUICK_SYMBOLS: readonly string[] = ["=", "+", "-", "*", "/", "^", "(", ")", ",", ":", ";", "$", '"', "!", "%", "<", ">", "&"];

export interface EntryEdit {
  text: string;
  /** Where the caret is afterwards. */
  caret: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Types `insert` at the caret, in place of the selection. `back` leaves the caret that many characters before the end of
 * what was typed (to land between the brackets of `SUM()`).
 */
export function insertTyped(text: string, selStart: number, selEnd: number, insert: string, back = 0): EntryEdit {
  const a = clamp(Math.min(selStart, selEnd), 0, text.length);
  const b = clamp(Math.max(selStart, selEnd), 0, text.length);
  return { text: text.slice(0, a) + insert + text.slice(b), caret: a + insert.length - clamp(back, 0, insert.length) };
}

/**
 * Where the caret goes when the left or right button is pressed. With part of the text selected, the caret goes to that
 * edge of it, as an arrow key does. A pair of UTF-16 units that makes one character (an emoji) is stepped over whole.
 */
export function caretAfter(text: string, selStart: number, selEnd: number, step: -1 | 1): number {
  const a = clamp(Math.min(selStart, selEnd), 0, text.length);
  const b = clamp(Math.max(selStart, selEnd), 0, text.length);
  if (a !== b) return step < 0 ? a : b;
  if (step < 0) {
    if (a === 0) return 0;
    const low = text.charCodeAt(a - 1);
    const high = a >= 2 ? text.charCodeAt(a - 2) : 0;
    return low >= 0xdc00 && low <= 0xdfff && high >= 0xd800 && high <= 0xdbff ? a - 2 : a - 1;
  }
  if (a >= text.length) return text.length;
  const high = text.charCodeAt(a);
  const low = a + 1 < text.length ? text.charCodeAt(a + 1) : 0;
  return high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff ? a + 2 : a + 1;
}

/**
 * Makes sure the text is a formula, for the function button: a leading `=` is added when there isn't one (the caret
 * stays on the same character).
 */
export function startFormula(text: string, selStart: number, selEnd: number): EntryEdit & { added: boolean } {
  if (text.startsWith("=")) return { text, caret: clamp(selEnd, 0, text.length), added: false };
  return { text: "=" + text, caret: text === "" ? 1 : clamp(selEnd, 0, text.length) + 1, added: true };
}

/**
 * The formula AutoSum types into the cell at `row`, `col`: a sum of the run of numbers just above it, or, with none there,
 * just to its left, as Excel does. With no numbers either way it is an empty `=SUM()` with the caret inside.
 * `isNumber` says whether the cell at a row and column holds a number.
 */
export function autoSumFormula(isNumber: (row: number, col: number) => boolean, row: number, col: number): EntryEdit {
  let top = row;
  while (top > 1 && isNumber(top - 1, col)) top--;
  if (top < row) return done(`${cellAddress(top, col)}:${cellAddress(row - 1, col)}`);
  let left = col;
  while (left > 1 && isNumber(row, left - 1)) left--;
  if (left < col) return done(`${cellAddress(row, left)}:${cellAddress(row, col - 1)}`);
  return { text: "=SUM()", caret: 5 };

  function done(range: string): EntryEdit {
    // One cell makes a one-cell range: write it as the cell alone, as Excel does.
    const [a, b] = range.split(":") as [string, string];
    const text = `=SUM(${a === b ? a : range})`;
    return { text, caret: text.length };
  }
}

/** The keyboards a cell entry can ask for: the numbers-and-point one for a number, the full one for anything else. */
export type EntryKeyboard = "decimal" | "text";

/**
 * Which on-screen keyboard to ask for. The numeric one only when the cell already holds (or is formatted for) a number and what
 * is typed so far is a plain number, so a formula or text still gets the full keyboard.
 */
export function entryKeyboard(text: string, numericCell: boolean): EntryKeyboard {
  return numericCell && /^[-+]?\d*[.,]?\d*$/.test(text) ? "decimal" : "text";
}

/**
 * Whether a cell is one for numbers, so a number keypad suits it: it holds a number (not a formula), in a format that isn't a date,
 * a time or text.
 */
export function numericEntry(cell: { v?: unknown; f?: string; fmt?: string } | undefined): boolean {
  if (!cell || cell.f !== undefined || typeof cell.v !== "number") return false;
  const fmt = cell.fmt;
  if (!fmt || fmt === "General") return true;
  const bare = fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
  return !/@|[ymdhs]|a\/p/i.test(bare);
}
