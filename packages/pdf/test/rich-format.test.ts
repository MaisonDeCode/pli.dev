import { describe, expect, it } from "vitest";
import { changedRange, cleanSpans, hasMark, moveSpans, openPdf, replaceRich, richText, setMark, textSegments, type FreeTextAnnot, type PageEdit, type PdfSession, type RichText } from "../src";
import { PdfFile } from "../src/cos/file";
import { isArray, isDict, isRef, isStream, textOf, type PdfDict, type PdfStream } from "../src/cos/objects";
import { extractText } from "../src/text";
import { blankPdf, newSession } from "./support/annots";
import { makePdf } from "./support/content";
import { renderPdf } from "./support/render";

const plain = (v: RichText) => textSegments(v.text, v.base, v.spans).map((s) => `${s.text}:${["bold", "italic", "underline", "strike"].filter((k) => s[k as "bold"]).join("+") || "-"}`);
const NOTHING = { bold: false, italic: false, underline: false, strike: false };

describe("formatting of parts of a text", () => {
  it("puts a mark on a stretch and takes it off again", () => {
    const start = richText("one two three", NOTHING);
    const bold = setMark(start, "bold", true, 4, 7);
    expect(plain(bold)).toEqual(["one :-", "two:bold", " three:-"]);
    expect(bold.spans).toEqual([{ start: 4, end: 7, bold: true }]);
    expect(hasMark(bold, "bold", 4, 7)).toBe(true);
    expect(hasMark(bold, "bold", 3, 7)).toBe(false);
    expect(setMark(bold, "bold", false, 4, 7)).toEqual(start);
  });

  it("makes a mark the whole text has part of the base", () => {
    const all = setMark(setMark(richText("abc", NOTHING), "italic", true, 0, 1), "italic", true, 1, 3);
    expect(all.base.italic).toBe(true);
    expect(all.spans).toEqual([]);
  });

  it("keeps marks on their characters when text is typed and deleted around them", () => {
    const v = setMark(richText("one two", NOTHING), "bold", true, 4, 7);
    // Typed before the bold word: not bold. Typed right after it: bold, like the letter before the caret.
    expect(plain(replaceRich(v, "one, two", { caret: 4 }))).toEqual(["one, :-", "two:bold"]);
    expect(plain(replaceRich(v, "one twos", { caret: 8 }))).toEqual(["one :-", "twos:bold"]);
    // A deletion that takes the bold part leaves none.
    expect(replaceRich(v, "one ", { caret: 4 }).spans).toEqual([]);
  });

  it("gives typed text the marks chosen for it", () => {
    const v = richText("ab", NOTHING);
    expect(plain(replaceRich(v, "abc", { caret: 3, typing: { underline: true } }))).toEqual(["ab:-", "c:underline"]);
    // Marks chosen in an empty text become what the whole text has.
    const first = replaceRich(richText("", NOTHING), "a", { caret: 1, typing: { bold: true } });
    expect(first.base.bold).toBe(true);
    expect(first.spans).toEqual([]);
  });

  it("uses the caret to say which of two equal letters is new", () => {
    expect(changedRange("aa", "aaa", 1)).toEqual({ start: 0, removed: 0, inserted: 1 });
    expect(changedRange("aa", "aaa", 3)).toEqual({ start: 2, removed: 0, inserted: 1 });
  });

  it("moves spans with the text and ignores broken ones", () => {
    expect(moveSpans("cat sat", "the cat sat", NOTHING, [{ start: 4, end: 7, bold: true }])).toEqual([{ start: 8, end: 11, bold: true }]);
    expect(cleanSpans([{ start: -4, end: 99, bold: true }, { start: 2, end: 1, bold: true }, { start: 0, end: 2 }, null, "x"], 5)).toEqual([{ start: 0, end: 5, bold: true }]);
    expect(cleanSpans("nonsense", 5)).toBeUndefined();
  });

  it("never cuts a character made of two code units in half", () => {
    const parts = textSegments("a\u{1F600}b", NOTHING, [{ start: 0, end: 2, bold: true }]).map((s) => s.text);
    expect(parts.join("")).toBe("a\u{1F600}b");
    for (const p of parts) expect(p).not.toMatch(/^[\udc00-\udfff]/);
  });
});

/** The appearance stream of the first annotation of the first page, as text, with the base fonts its names stand for. */
function appearanceOf(bytes: Uint8Array): { ops: string; fonts: Map<string, string>; dict: PdfDict } {
  const file = PdfFile.open(bytes);
  const page = file.pages()[0]!;
  const list = file.get(page.dict.get("Annots"));
  if (!isArray(list)) throw new Error("no annotations");
  const annot = file.get(list[0]!);
  if (!isDict(annot)) throw new Error("no annotation");
  const ap = file.get(annot.get("AP"));
  if (!isDict(ap)) throw new Error("no appearance");
  const stream = file.get(ap.get("N")) as PdfStream;
  expect(isStream(stream)).toBe(true);
  const fonts = new Map<string, string>();
  const resources = file.get(stream.dict.get("Resources"));
  const dict = isDict(resources) ? file.get(resources.get("Font")) : null;
  if (isDict(dict)) {
    for (const name of dict.keys()) {
      const font = file.get(dict.get(name)!);
      const base = isDict(font) ? file.get(font.get("BaseFont")) : null;
      fonts.set(name, (base as { value?: string } | null)?.value ?? "");
    }
  }
  expect(isRef(ap.get("N")!)).toBe(true);
  return { ops: Array.from(file.decode(stream), (c) => String.fromCharCode(c)).join(""), fonts, dict: annot };
}

/** The strings an appearance writes, each with the base font it is written in. */
function written(a: { ops: string; fonts: Map<string, string> }): string[] {
  const out: string[] = [];
  let font = "";
  for (const m of a.ops.matchAll(/\/(\S+)\s+[\d.]+\s+Tf|(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f]*>)\s*Tj/g)) {
    if (m[1]) font = a.fonts.get(m[1]) ?? m[1];
    else {
      const s = m[2]!;
      const text = s.startsWith("(") ? s.slice(1, -1) : String.fromCharCode(...(s.slice(1, -1).match(/../g) ?? []).map((h) => parseInt(h, 16)));
      out.push(`${text}|${font}`);
    }
  }
  return out;
}

const fills = (ops: string) => [...ops.matchAll(/([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re\s+f\b/g)].map((m) => ({ x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]! }));

const box = (s: PdfSession, id: string) => s.annots.get(id) as FreeTextAnnot;

describe("a text box with formatted parts", () => {
  it("is written with a font per weight and slant, and lines for underline and strikethrough", async () => {
    const s = await newSession(blankPdf());
    s.annots.addFreeText(s.doc.pages[0]!.id, { x: 10, y: 10, w: 180, h: 40 }, "plain bold under gone", {
      size: 12,
      spans: [
        { start: 6, end: 10, bold: true },
        { start: 11, end: 16, underline: true, italic: true },
        { start: 17, end: 21, strike: true },
      ],
    });
    const out = await s.save();
    const a = appearanceOf(out);
    expect(written(a)).toEqual(["plain |Helvetica", "bold|Helvetica-Bold", " |Helvetica", "under|Helvetica-Oblique", " |Helvetica", "gone|Helvetica"]);
    const lines = fills(a.ops);
    expect(lines).toHaveLength(2);
    // The underline sits under the baseline and the strikethrough above it, over different words.
    expect(lines[0]!.y).toBeLessThan(lines[1]!.y);
    expect(lines[0]!.x + lines[0]!.w).toBeLessThanOrEqual(lines[1]!.x);
    expect(textOf(a.dict.get("RC") as never)).toContain('<span style="font-weight:bold;font-style:normal;text-decoration:none">bold</span>');
    await renderPdf(out, 0);
  });

  it("comes back from the saved file as it was", async () => {
    const s = await newSession(blankPdf());
    s.annots.addFreeText(s.doc.pages[0]!.id, { x: 10, y: 10, w: 180, h: 60 }, "first line\nsecond line", {
      underline: true,
      spans: [{ start: 11, end: 17, bold: true, underline: false }],
    });
    const again = await openPdf(await s.save());
    const read = again.doc.pages[0]!.annots[0] as FreeTextAnnot;
    expect(read.text).toBe("first line\nsecond line");
    expect(read.style.underline).toBe(true);
    expect(read.spans).toEqual([{ start: 11, end: 17, bold: true, underline: false }]);
    // Saved once more without a change, it is the same.
    const third = await openPdf(await again.save());
    expect((third.doc.pages[0]!.annots[0] as FreeTextAnnot).spans).toEqual(read.spans);
  });

  it("drops the parts when the whole box is given one value, and keeps them on their letters when the string changes", async () => {
    const s = await newSession(blankPdf());
    const id = s.annots.addFreeText(s.doc.pages[0]!.id, { x: 10, y: 10, w: 180, h: 40 }, "a bold word", { spans: [{ start: 2, end: 6, bold: true, italic: true }] });
    s.annots.setText(id, "such a bold word");
    expect(box(s, id).spans).toEqual([{ start: 7, end: 11, bold: true, italic: true }]);
    s.annots.restyle(id, { bold: false });
    expect(box(s, id).spans).toEqual([{ start: 7, end: 11, italic: true }]);
    s.annots.restyle(id, { italic: true });
    expect(box(s, id).spans).toBeUndefined();
    expect(box(s, id).style.italic).toBe(true);
    s.undo();
    expect(box(s, id).spans).toEqual([{ start: 7, end: 11, italic: true }]);
  });

  it("keeps no leftover formatting in the file once it is taken away", async () => {
    const s = await newSession(blankPdf());
    s.annots.addFreeText(s.doc.pages[0]!.id, { x: 10, y: 10, w: 180, h: 40 }, "under", { underline: true });
    const first = await openPdf(await s.save());
    const id = first.doc.pages[0]!.annots[0]!.id;
    first.annots.restyle(id, { underline: false });
    const a = appearanceOf(await first.save());
    expect(a.dict.has("RC")).toBe(false);
    expect(a.dict.has("PliRich")).toBe(false);
    expect(fills(a.ops)).toEqual([]);
  });
});

describe("rewritten page text with formatted parts", () => {
  const BODY = "BT /F1 12 Tf 20 170 Td (The quick brown fox) Tj ET";
  const contentOf = (bytes: Uint8Array): string => {
    const file = PdfFile.open(bytes);
    const c = file.get(file.pages()[0]!.dict.get("Contents"));
    const streams = isArray(c) ? c.map((r) => file.get(r) as PdfStream) : [c as PdfStream];
    return streams.map((s) => Array.from(file.decode(s), (x) => String.fromCharCode(x)).join("")).join("\n");
  };

  it("writes each stretch in its own font, one after the other, with underline and strikethrough drawn", async () => {
    const s = await openPdf(makePdf({ content: BODY }));
    const run = (await s.content.runs(s.doc.pages[0]!.id))[0]!;
    await s.content.replaceText(run.id, "The quick brown fox", {
      spans: [
        { start: 4, end: 9, bold: true },
        { start: 10, end: 15, italic: true, underline: true },
        { start: 16, end: 19, strike: true },
      ],
    });
    const edit = s.doc.pages[0]!.edits![0] as Extract<PageEdit, { type: "text" }>;
    expect(edit.spans).toHaveLength(3);
    const out = await s.save();
    const text = extractText(PdfFile.open(out), 0);
    expect(text.text).toContain("The quick brown fox");
    const ops = contentOf(out);
    // Six stretches that look different, so six strings in one text object.
    const block = /BT[\s\S]*?ET/g;
    const mine = ops.match(block)!.find((b) => (b.match(/Tj/g) ?? []).length === 6)!;
    expect(mine).toBeTruthy();
    const lines = fills(ops);
    expect(lines).toHaveLength(2);
    // Under the third word and through the fourth, each as wide as its word.
    expect(lines[0]!.w).toBeGreaterThan(20);
    expect(lines[0]!.x).toBeLessThan(lines[1]!.x);
    expect(lines[0]!.y).toBeLessThan(0);
    expect(lines[1]!.y).toBeGreaterThan(0);
    // The saved file has the bold word in a bold font and the italic word in a slanted one.
    const reopened = await openPdf(out);
    const runs = await reopened.content.runs(reopened.doc.pages[0]!.id);
    expect(runs.length).toBeGreaterThan(0);
    const fonts = (await reopened.content.text(reopened.doc.pages[0]!.id)).runs.map((r) => `${r.text.trim()}|${r.font.bold ? "b" : ""}${r.font.italic ? "i" : ""}`);
    expect(fonts).toContain("quick|b");
    expect(fonts).toContain("brown|i");
    await renderPdf(out, 0);
  });

  it("underlines the whole line when the edit says so", async () => {
    const s = await openPdf(makePdf({ content: BODY }));
    const run = (await s.content.runs(s.doc.pages[0]!.id))[0]!;
    await s.content.replaceText(run.id, run.text, { underline: true });
    const lines = fills(contentOf(await s.save()));
    expect(lines).toHaveLength(1);
    const plan = await s.content.planText(run.id, run.text, { underline: true });
    expect(lines[0]!.w).toBeCloseTo(plan.width, 0);
  });

  it("counts every stretch when it says how wide the new text is", async () => {
    const s = await openPdf(makePdf({ content: BODY }));
    const run = (await s.content.runs(s.doc.pages[0]!.id))[0]!;
    const regular = await s.content.planText(run.id, run.text);
    const part = await s.content.planText(run.id, run.text, { spans: [{ start: 0, end: 9, bold: true }] });
    const all = await s.content.planText(run.id, run.text, { bold: true });
    expect(part.width).toBeGreaterThan(regular.width);
    expect(part.width).toBeLessThan(all.width);
  });

  it("keeps formatting on its letters when find and replace changes the line", async () => {
    const s = await openPdf(makePdf({ content: BODY }));
    const run = (await s.content.runs(s.doc.pages[0]!.id))[0]!;
    await s.content.replaceText(run.id, run.text, { spans: [{ start: 16, end: 19, bold: true }] });
    await s.content.replaceAll("quick", "very slow");
    const edit = s.doc.pages[0]!.edits![0] as Extract<PageEdit, { type: "text" }>;
    expect(edit.text).toBe("The very slow brown fox");
    expect(edit.text.slice(edit.spans![0]!.start, edit.spans![0]!.end)).toBe("fox");
  });
});
