/**
 * Formatting for parts of a text box or of a rewritten line of page text: bold, italic, underline and strikethrough.
 *
 * The text stays one plain string (`text`), so search, comments and sync see it as before. What the whole text has is said
 * once (a text box's `style`, a page edit's own fields), and `spans` says which characters differ from it. Offsets count
 * UTF-16 units, like a JavaScript string's. Everything here is plain data in, plain data out.
 */

export type TextMark = "bold" | "italic" | "underline" | "strike";

export const TEXT_MARKS: readonly TextMark[] = ["bold", "italic", "underline", "strike"];

export type TextMarks = { [K in TextMark]?: boolean };

/** Every mark said, one way or the other. */
export type FullMarks = { [K in TextMark]: boolean };

/** The characters from `start` to just before `end` that differ from the whole text: only the marks that differ are given. */
export interface TextSpan extends TextMarks {
  start: number;
  end: number;
}

/** A text with what all of it has (`base`) and where parts of it differ (`spans`). */
export interface RichText {
  text: string;
  base: FullMarks;
  spans: TextSpan[];
}

/** A stretch of text with one look. */
export interface TextSegment extends FullMarks {
  text: string;
  start: number;
  end: number;
}

export const fullMarks = (m: TextMarks | undefined): FullMarks => ({ bold: !!m?.bold, italic: !!m?.italic, underline: !!m?.underline, strike: !!m?.strike });

const sameMarks = (a: FullMarks, b: FullMarks): boolean => TEXT_MARKS.every((k) => a[k] === b[k]);

const clampIndex = (n: number, length: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(length, Math.trunc(n))) : 0);

/** The marks of every character: the base with the spans laid over it. Spans past the end are cut off. */
export function marksPerChar(length: number, base: TextMarks, spans?: readonly TextSpan[]): FullMarks[] {
  const whole = fullMarks(base);
  const out: FullMarks[] = Array.from({ length }, () => whole);
  for (const span of spans ?? []) {
    const end = clampIndex(span.end, length);
    for (let i = clampIndex(span.start, length); i < end; i++) {
      const next = { ...out[i]! };
      for (const k of TEXT_MARKS) if (typeof span[k] === "boolean") next[k] = span[k]!;
      out[i] = next;
    }
  }
  return out;
}

/**
 * The shortest description of per-character marks: a mark that every character has (or that none has) becomes part of the
 * base, and the spans hold only what differs. With no characters, the base is kept as it is.
 */
export function compactMarks(chars: readonly FullMarks[], base: TextMarks): { base: FullMarks; spans: TextSpan[] } {
  const whole = fullMarks(base);
  if (chars.length > 0) {
    for (const k of TEXT_MARKS) {
      const first = chars[0]![k];
      if (chars.every((c) => c[k] === first)) whole[k] = first;
    }
  }
  const spans: TextSpan[] = [];
  let open: TextSpan | null = null;
  let openMarks: FullMarks | null = null;
  chars.forEach((c, i) => {
    if (open && openMarks && sameMarks(openMarks, c)) {
      open.end = i + 1;
      return;
    }
    open = null;
    openMarks = null;
    if (sameMarks(c, whole)) return;
    const span: TextSpan = { start: i, end: i + 1 };
    for (const k of TEXT_MARKS) if (c[k] !== whole[k]) span[k] = c[k];
    spans.push(span);
    open = span;
    openMarks = c;
  });
  return { base: whole, spans };
}

/** The text cut into stretches that look the same, in order. An empty text has none. */
export function textSegments(text: string, base: TextMarks, spans?: readonly TextSpan[]): TextSegment[] {
  if (!spans || spans.length === 0) return text === "" ? [] : [{ text, start: 0, end: text.length, ...fullMarks(base) }];
  const chars = marksPerChar(text.length, base, spans);
  const out: TextSegment[] = [];
  let start = 0;
  for (let i = 1; i <= text.length; i++) {
    if (i < text.length && sameMarks(chars[i]!, chars[start]!)) continue;
    // A pair of code units that make one character is never cut in two.
    const code = i < text.length ? text.charCodeAt(i) : 0;
    if (code >= 0xdc00 && code <= 0xdfff) continue;
    out.push({ text: text.slice(start, i), start, end: i, ...chars[start]! });
    start = i;
  }
  return out;
}

export function richText(text: string, base: TextMarks, spans?: readonly TextSpan[]): RichText {
  const m = compactMarks(marksPerChar(text.length, base, spans), base);
  return { text, ...m };
}

/** Whether every character from `start` to `end` has the mark. With an empty stretch: whether a character typed there would. */
export function hasMark(value: RichText, mark: TextMark, start: number, end: number): boolean {
  if (end <= start) return typingMarks(value, start)[mark];
  return marksPerChar(value.text.length, value.base, value.spans)
    .slice(start, end)
    .every((c) => c[mark]);
}

/** The marks that text typed at `at` takes: those of the character before it (at the very start, of the one after it). */
export function typingMarks(value: RichText, at: number): FullMarks {
  if (value.text.length === 0) return { ...value.base };
  const chars = marksPerChar(value.text.length, value.base, value.spans);
  return { ...chars[clampIndex(at > 0 ? at - 1 : 0, value.text.length - 1)]! };
}

/** The text with a mark put on or taken off the characters from `start` to `end`. */
export function setMark(value: RichText, mark: TextMark, on: boolean, start: number, end: number): RichText {
  const chars = marksPerChar(value.text.length, value.base, value.spans);
  for (let i = clampIndex(start, chars.length); i < clampIndex(end, chars.length); i++) chars[i] = { ...chars[i]!, [mark]: on };
  return { text: value.text, ...compactMarks(chars, value.base) };
}

/** Which part changed between two strings. `caret` (where the cursor ended up) settles it when letters repeat. */
export function changedRange(before: string, after: string, caret?: number): { start: number; removed: number; inserted: number } {
  const limit = Math.min(before.length, after.length);
  let tail = 0;
  // With a caret, what comes after it did not change.
  const maxTail = caret === undefined ? limit : Math.min(limit, after.length - clampIndex(caret, after.length));
  while (tail < maxTail && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  let head = 0;
  while (head < limit - tail && before[head] === after[head]) head++;
  return { start: head, removed: before.length - tail - head, inserted: after.length - tail - head };
}

/**
 * The text after it was changed to `next`: characters that stayed keep their marks; new ones take `typing` when given,
 * otherwise the marks of the character before them (of what they replaced, when something was replaced).
 */
export function replaceRich(value: RichText, next: string, options: { caret?: number; typing?: TextMarks } = {}): RichText {
  if (next === value.text) return value;
  const { start, removed, inserted } = changedRange(value.text, next, options.caret);
  const chars = marksPerChar(value.text.length, value.base, value.spans);
  const inherited = removed > 0 ? chars[start]! : typingMarks(value, start);
  const added = { ...inherited, ...(options.typing ?? {}) } as FullMarks;
  chars.splice(start, removed, ...Array.from({ length: inserted }, () => added));
  // Marks chosen before the first letter are what the whole text has until something differs.
  const base = value.text.length === 0 ? added : value.base;
  return { text: next, ...compactMarks(chars, base) };
}

/** Spans kept in place when only the string is changed (a script, find and replace). */
export function moveSpans(before: string, after: string, base: TextMarks, spans: readonly TextSpan[]): TextSpan[] {
  const next = replaceRich({ text: before, base: fullMarks(base), spans: [...spans] }, after);
  // The base may have changed (what differed is now all there is): say it against the base the caller keeps.
  return spansAgainst(next, base);
}

/** The spans of a text measured against a base the caller keeps, even where all of the text differs from it. */
export function spansAgainst(value: RichText, base: TextMarks): TextSpan[] {
  const whole = fullMarks(base);
  const chars = marksPerChar(value.text.length, value.base, value.spans);
  const spans: TextSpan[] = [];
  let previous: FullMarks | null = null;
  chars.forEach((c, i) => {
    const last = spans[spans.length - 1];
    if (sameMarks(c, whole)) previous = null;
    else if (previous && last && sameMarks(previous, c)) last.end = i + 1;
    else {
      const span: TextSpan = { start: i, end: i + 1 };
      for (const k of TEXT_MARKS) if (c[k] !== whole[k]) span[k] = c[k];
      spans.push(span);
      previous = c;
    }
  });
  return spans;
}

/** Spans without what they say about the given marks (the whole text is being given one value). */
export function dropMarks(spans: readonly TextSpan[] | undefined, marks: readonly TextMark[]): TextSpan[] {
  const out: TextSpan[] = [];
  for (const span of spans ?? []) {
    const next: TextSpan = { ...span };
    for (const k of marks) delete next[k];
    if (TEXT_MARKS.some((k) => typeof next[k] === "boolean")) out.push(next);
  }
  return out;
}

/** Spans as they may safely be used on a text of this length (they come from files and from other people). Undefined for none. */
export function cleanSpans(spans: unknown, length: number): TextSpan[] | undefined {
  if (!Array.isArray(spans)) return undefined;
  const out: TextSpan[] = [];
  for (const raw of spans.slice(0, 10_000)) {
    if (!raw || typeof raw !== "object") continue;
    const s = raw as Record<string, unknown>;
    if (typeof s.start !== "number" || typeof s.end !== "number") continue;
    const span: TextSpan = { start: clampIndex(s.start, length), end: clampIndex(s.end, length) };
    if (span.end <= span.start) continue;
    let says = false;
    for (const k of TEXT_MARKS) {
      if (typeof s[k] !== "boolean") continue;
      span[k] = s[k] as boolean;
      says = true;
    }
    if (says) out.push(span);
  }
  return out.length ? out : undefined;
}
