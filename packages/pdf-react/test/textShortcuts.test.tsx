// @vitest-environment jsdom
// The formatting keys while text is written, in both kinds of text the editor has, and that what they do is saved.
import { describe, expect, it } from "vitest";
import { act } from "react";
import { openPdf, textSegments, type FreeTextAnnot, type PageEdit, type PdfSession } from "@pli.dev/pdf";
import { formatKey, shortcutGroups } from "../src";
import { annots, byLabel, click, flush, host, key, mount, q, run, selectInTextField, tap, typeInField, useAnnotHost } from "./annotHarness";
import { chooseMenu, fire, qa } from "./harness";
import { centre, chooseEdit, editPdf, editor, mountEditor, runOf, tap as tapPage, useEditHost } from "./editHarness";

useAnnotHost();
useEditHost();

const P0 = "p:main:0";
const field = () => q(".pli-pdf-text-editor", host);
const bar = () => q(".pli-pdf-formatbar");
const pressed = (label: string) => byLabel(label, bar()).getAttribute("aria-pressed");

/** Presses a key in the field and says whether the browser's own use of it was stopped. */
async function press(el: Element, k: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init });
  await act(async () => void el.dispatchEvent(event));
  return event.defaultPrevented;
}
const mod = { ctrlKey: true } as const;
const modShift = { ctrlKey: true, shiftKey: true } as const;

/** What each stretch of a text looks like: `word:bu`. */
const looks = (a: Pick<FreeTextAnnot, "text" | "style" | "spans">) =>
  textSegments(a.text, a.style, a.spans).map((s) => `${s.text}:${s.bold ? "b" : ""}${s.italic ? "i" : ""}${s.underline ? "u" : ""}${s.strike ? "s" : ""}`);
/** What the field shows, the same way. */
const shown = (el: Element) =>
  [...el.querySelectorAll<HTMLElement>("span[data-m]")].map((s) => `${s.textContent}:${s.style.fontWeight === "700" ? "b" : ""}${s.style.fontStyle === "italic" ? "i" : ""}${s.style.textDecoration.includes("underline") ? "u" : ""}${s.style.textDecoration.includes("line-through") ? "s" : ""}`);

async function newBox(text: string) {
  // A session made from a real file, so that what is typed can be saved.
  const m = await mount({ session: await openPdf(editPdf()) });
  await click(byLabel("Text box", host));
  await tap([100, 100]);
  await flush();
  await typeInField(field(), text);
  return m;
}
const only = (session: PdfSession) => annots(session)[0] as FreeTextAnnot;

describe("which key asks for which format", () => {
  const k = (key: string, more: object = {}) => formatKey({ key, ctrlKey: false, metaKey: true, shiftKey: false, altKey: false, ...more });

  it("has the keys of Pli Docs, with Cmd or Ctrl", () => {
    expect(k("b")).toEqual({ type: "mark", mark: "bold" });
    expect(k("I")).toEqual({ type: "mark", mark: "italic" });
    expect(k("u", { metaKey: false, ctrlKey: true })).toEqual({ type: "mark", mark: "underline" });
    expect(k("X", { shiftKey: true })).toEqual({ type: "mark", mark: "strike" });
    expect(k("\\")).toEqual({ type: "clear" });
    expect(k(">", { shiftKey: true, code: "Period" })).toEqual({ type: "size", dir: 1 });
    expect(k("<", { shiftKey: true, code: "Comma" })).toEqual({ type: "size", dir: -1 });
    expect(k("E", { shiftKey: true })).toEqual({ type: "align", align: "center" });
    expect(k("z")).toEqual({ type: "undo" });
    expect(k("Z", { shiftKey: true })).toEqual({ type: "redo" });
    expect(k("y")).toEqual({ type: "redo" });
  });

  it("works by the physical key where the letters are not Latin, and leaves other keys alone", () => {
    expect(k("и", { code: "KeyB" })).toEqual({ type: "mark", mark: "bold" });
    expect(k("c")).toBeNull();
    expect(k("v")).toBeNull();
    expect(k("a")).toBeNull();
    // AltGr arrives as Ctrl+Alt: it types characters
    expect(k("b", { altKey: true })).toBeNull();
    expect(formatKey({ key: "b", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toBeNull();
  });

  it("is listed with the other shortcuts", () => {
    const rows = shortcutGroups().find((g) => g.group === "Text formatting")!.rows;
    expect(rows.map((r) => r.action).join(" ")).toMatch(/Bold.*Italic.*Underline.*Strikethrough/);
  });
});

describe("typing in a text box", () => {
  it("formats the selection with Cmd or Ctrl B, I, U and Shift+X, shows it, and saves it", async () => {
    const m = await newBox("plain bold slant under gone");
    const pick = async (word: string, k: string, init: KeyboardEventInit = mod) => {
      const at = field().textContent!.indexOf(word);
      await selectInTextField(field(), at, at + word.length);
      expect(await press(field(), k, init)).toBe(true);
    };
    await pick("bold", "b");
    expect(pressed("Bold")).toBe("true");
    await pick("slant", "i", { metaKey: true });
    await pick("under", "u");
    await pick("gone", "x", modShift);
    const want = ["plain :", "bold:b", " :", "slant:i", " :", "under:u", " :", "gone:s"];
    expect(shown(field())).toEqual(want);
    expect(pressed("Bold")).toBe("false");
    expect(pressed("Strikethrough")).toBe("true");
    await press(field(), "Escape");
    await flush();
    expect(looks(only(m.session))).toEqual(want);
    // the page draws the same
    const drawn = qa(".pli-pdf-annot[data-type=freetext] tspan tspan").map((t) => `${t.textContent}|${t.getAttribute("font-weight")}|${t.getAttribute("text-decoration")}`);
    expect(drawn).toContain("bold|700|none");
    expect(drawn).toContain("under|400|underline");
    expect(drawn).toContain("gone|400|line-through");
    // and it is all in the saved file
    const again = await openPdf(await m.session.save());
    expect(looks(again.doc.pages[0]!.annots[0] as FreeTextAnnot)).toEqual(want);
  });

  it("toggles off what the whole selection has, and puts it on all of a selection that has it in part", async () => {
    const m = await newBox("half bold here");
    await selectInTextField(field(), 5, 9);
    await press(field(), "b", mod);
    await selectInTextField(field(), 0, 9);
    await press(field(), "b", mod);
    expect(shown(field())).toEqual(["half bold:b", " here:"]);
    await press(field(), "b", mod);
    expect(shown(field())).toEqual(["half bold here:"]);
    await press(field(), "Escape");
    expect(only(m.session).style.bold).toBeUndefined();
    expect(only(m.session).spans).toBeUndefined();
  });

  it("applies a format chosen at the caret to what is typed next, and forgets it when the caret moves", async () => {
    const m = await newBox("start ");
    await press(field(), "b", mod);
    expect(pressed("Bold")).toBe("true");
    // nothing already typed changes
    expect(shown(field())).toEqual(["start :"]);
    await typeInField(field(), "start s");
    await typeInField(field(), "start so");
    expect(shown(field())).toEqual(["start :", "so:b"]);
    await press(field(), "b", mod);
    await typeInField(field(), "start so.");
    expect(shown(field())).toEqual(["start :", "so:b", ".:"]);
    // chosen, then the caret moves: not applied
    await press(field(), "i", mod);
    await selectInTextField(field(), 2, 2);
    expect(pressed("Italic")).toBe("false");
    await typeInField(field(), "stXart so.", 3);
    expect(shown(field())).toEqual(["stXart :", "so:b", ".:"]);
    await press(field(), "Escape");
    expect(looks(only(m.session))).toEqual(["stXart :", "so:b", ".:"]);
  });

  it("makes a new, empty box bold from the first letter", async () => {
    const m = await mount();
    await click(byLabel("Text box", host));
    await tap([100, 100]);
    await flush();
    await press(field(), "b", mod);
    expect(pressed("Bold")).toBe("true");
    expect(field().style.fontWeight).toBe("700");
    await typeInField(field(), "B");
    await press(field(), "Escape");
    expect(only(m.session).style.bold).toBe(true);
    expect(only(m.session).spans).toBeUndefined();
  });

  it("clears formatting, changes the size, aligns, and keeps the browser away from those keys", async () => {
    const m = await newBox("some words");
    await selectInTextField(field(), 0, 4);
    await press(field(), "b", mod);
    await press(field(), "u", mod);
    expect(await press(field(), "\\", mod)).toBe(true);
    expect(shown(field())).toEqual(["some words:"]);
    expect(await press(field(), ">", { ...modShift, code: "Period" })).toBe(true);
    expect(field().style.fontSize).toBe("14px");
    await press(field(), "<", { ...modShift, code: "Comma" });
    expect(field().style.fontSize).toBe("12px");
    // Ctrl+Shift+R would reload the page
    expect(await press(field(), "R", modShift)).toBe(true);
    expect(field().style.textAlign).toBe("right");
    await press(field(), "E", modShift);
    await press(field(), "Escape");
    expect(only(m.session).style.align).toBe("center");
    // a key that is not a format is the browser's
    await run(() => m.c().beginEdit(P0, only(m.session), false));
    expect(await press(field(), "c", mod)).toBe(false);
    expect(await press(field(), "a", mod)).toBe(false);
  });

  it("takes back and brings back typing and formats with Cmd+Z inside the field", async () => {
    await newBox("one two");
    await selectInTextField(field(), 4, 7);
    await press(field(), "b", mod);
    expect(shown(field())).toEqual(["one :", "two:b"]);
    expect(await press(field(), "z", mod)).toBe(true);
    expect(shown(field())).toEqual(["one two:"]);
    await press(field(), "z", modShift);
    expect(shown(field())).toEqual(["one :", "two:b"]);
  });

  it("takes the browser's own format commands as its own, and pastes plain text only", async () => {
    const m = await newBox("menu");
    await selectInTextField(field());
    const before = new Event("beforeinput", { bubbles: true, cancelable: true }) as Event & { inputType: string };
    before.inputType = "formatBold";
    await fire(field(), before);
    expect(before.defaultPrevented).toBe(true);
    expect(shown(field())).toEqual(["menu:b"]);
    await selectInTextField(field(), 4, 4);
    const paste = new Event("paste", { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
    paste.clipboardData = { getData: (type: string) => (type === "text/plain" ? " bar\r\nbaz" : "<h1>no</h1>"), files: [] };
    await fire(field(), paste);
    expect(paste.defaultPrevented).toBe(true);
    expect(field().querySelector("h1")).toBeNull();
    await press(field(), "Escape");
    expect(only(m.session).text).toBe("menu bar\nbaz");
    expect(only(m.session).style.bold).toBe(true);
  });

  it("keeps the focus on the document when the box is finished from the keyboard, so the next key still reaches the editor", async () => {
    const m = await newBox("keys after");
    field().focus();
    await press(field(), "Escape");
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    expect(document.activeElement).toBe(q(".pli-pdf-scroller", host));
    await press(document.activeElement!, "b", mod);
    expect(only(m.session).style.bold).toBe(true);
  });

  it("keeps the second press of a double press from the browser, which would take the focus off the box it opens", async () => {
    const m = await mount();
    await run(() => m.session.annots.add(P0, { type: "freetext", rect: { x: 100, y: 100, w: 160, h: 40 }, text: "Open me", style: { family: "Helvetica", size: 12, color: "#000000" } } as never, { select: false }));
    await click(byLabel("Select", host));
    const layer = () => q(".pli-pdf-interact", host);
    const presses: boolean[] = [];
    const seen = (e: Event) => void presses.push(e.defaultPrevented);
    document.addEventListener("pointerdown", seen);
    await tap([120, 110]);
    expect(layer()).not.toBeNull();
    await tap([120, 110]);
    document.removeEventListener("pointerdown", seen);
    expect(field()).not.toBeNull();
    expect(presses).toEqual([false, true]);
  });

  it("remembers all four formats of the last box for the next one", async () => {
    const m = await mount();
    await run(() => m.session.annots.add(P0, { type: "freetext", rect: { x: 100, y: 100, w: 160, h: 40 }, text: "Hello", style: { family: "Helvetica", size: 12, color: "#000000" } } as never));
    await flush();
    await key(q(".pli-pdf-scroller", host), "u", mod);
    await key(q(".pli-pdf-scroller", host), "X", modShift);
    expect(m.c().newTextBox({ x: 0, y: 0, w: 100, h: 20 }).style).toMatchObject({ underline: true, strike: true });
  });

  it("does not change a box that is only opened and closed, even when its text takes more room than the box", async () => {
    const m = await mount();
    const id = await run(() => m.session.annots.add(P0, { type: "freetext", rect: { x: 100, y: 100, w: 60, h: 20 }, text: "more text than this small box can hold", style: { family: "Helvetica", size: 12, color: "#000000" } } as never));
    await flush();
    const before = m.session.doc;
    const tall = Object.getOwnPropertyDescriptor(Element.prototype, "scrollHeight")!;
    Object.defineProperty(Element.prototype, "scrollHeight", { configurable: true, get: () => 90 });
    try {
      await run(() => m.c().beginEdit(P0, m.session.annots.get(id) as never, false));
      await flush();
      expect(field()).not.toBeNull();
      expect(m.session.doc).toBe(before);
      // typing is a change, and then the box grows to hold it
      await typeInField(field(), "more text than this small box can hold!");
      await flush();
      expect((m.session.annots.get(id) as FreeTextAnnot).rect.h).toBe(90);
    } finally {
      Object.defineProperty(Element.prototype, "scrollHeight", tall);
    }
  });

  it("still has the bar for a picked text box when the Text box tool is not offered", async () => {
    const m = await mount({ kit: { tools: ["select"] } });
    expect(bar()).toBeNull();
    await run(() => m.session.annots.add(P0, { type: "freetext", rect: { x: 100, y: 100, w: 160, h: 40 }, text: "from the file", style: { family: "Helvetica", size: 12, color: "#000000" } } as never));
    await flush();
    expect(bar().getAttribute("data-target")).toBe("box");
  });

  it("saves with Cmd or Ctrl+S while typing, with what was typed, and keeps the browser from saving the web page", async () => {
    const saved: Uint8Array[] = [];
    const m = await mount({ session: await openPdf(editPdf()), props: { onSave: (bytes: Uint8Array) => void saved.push(bytes) } });
    await click(byLabel("Text box", host));
    await tap([100, 100]);
    await flush();
    await typeInField(field(), "typed then saved");
    expect(await press(field(), "s", { metaKey: true })).toBe(true);
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
    await flush();
    expect(only(m.session).text).toBe("typed then saved");
    expect(saved).toHaveLength(1);
    expect((await openPdf(saved[0]!)).doc.pages[0]!.annots[0]).toMatchObject({ text: "typed then saved" });
  });

  it("formats selected boxes that are not being typed in, but not while the focus is somewhere else", async () => {
    const m = await mount();
    const id = await run(() => m.session.annots.add(P0, { type: "freetext", rect: { x: 100, y: 100, w: 160, h: 40 }, text: "Hello", style: { family: "Helvetica", size: 12, color: "#000000" } } as never));
    await flush();
    const style = () => (m.session.annots.get(id) as FreeTextAnnot).style;
    await key(q(".pli-pdf-scroller", host), "u", mod);
    expect(style().underline).toBe(true);
    await key(q(".pli-pdf-scroller", host), "X", modShift);
    expect(style().strike).toBe(true);
    await key(q(".pli-pdf-scroller", host), "\\", mod);
    expect(style()).toEqual({ family: "Helvetica", size: 12, color: "#000000" });
    // in the page box of the status bar the keys are the field's own
    const pageBox = q("input[aria-label='Page number']", host);
    expect(await press(pageBox, "b", mod)).toBe(false);
    expect(await press(pageBox, "u", mod)).toBe(false);
    expect(style().bold).toBeUndefined();
    expect(style().underline).toBeUndefined();
    // and in the sidebar
    expect(await press(q(".pli-pdf-sidebar", host), "b", mod)).toBe(false);
    expect(style().bold).toBeUndefined();
  });
});

describe("retyping a line of the page", () => {
  const LINE = "Revenue grew by ten percent";
  const edit = (s: PdfSession) => s.doc.pages[0]!.edits?.[0] as Extract<PageEdit, { type: "text" }> | undefined;

  async function onLine() {
    const m = await mountEditor(editPdf());
    await chooseEdit();
    const r = await runOf(m.session, LINE);
    await tapPage(centre(r.box));
    await flush();
    return { ...m, run: r };
  }

  it("formats the selected words with the keys, shows them in the field and on the page, and saves them", async () => {
    const { session } = await onLine();
    await selectInTextField(editor()!, 0, 7);
    expect(await press(editor()!, "b", { metaKey: true })).toBe(true);
    await selectInTextField(editor()!, 16, 19);
    expect(await press(editor()!, "i", { metaKey: true })).toBe(true);
    expect(await press(editor()!, "u", { metaKey: true })).toBe(true);
    expect(pressed("Underline")).toBe("true");
    const want = ["Revenue:b", " grew by :", "ten:iu", " percent:"];
    expect(shown(editor()!)).toEqual(want);
    await press(editor()!, "Enter");
    await flush();
    expect(edit(session)!.spans).toEqual([
      { start: 0, end: 7, bold: true },
      { start: 16, end: 19, italic: true, underline: true },
    ]);
    expect(edit(session)!.bold).toBeUndefined();
    const preview = qa(".pli-edit-new tspan").map((t) => `${t.textContent}|${t.getAttribute("font-weight")}|${t.getAttribute("font-style")}|${t.getAttribute("text-decoration")}`);
    expect(preview).toEqual(["Revenue|700|normal|none", " grew by |400|normal|none", "ten|400|italic|underline", " percent|400|normal|none"]);
    // the saved file has the words in a bold and a slanted font
    const saved = await openPdf(await session.save());
    const fonts = (await saved.content.text(saved.doc.pages[0]!.id)).runs.map((r) => `${r.text.trim()}|${r.font.bold ? "b" : ""}${r.font.italic ? "i" : ""}`);
    expect(fonts).toContain("Revenue|b");
    expect(fonts).toContain("ten|i");
    expect(fonts).toContain("grew by|");
  });

  it("applies a format at the caret to what is typed next", async () => {
    const { session } = await onLine();
    await press(editor()!, "u", mod);
    await typeInField(editor()!, `${LINE}!`);
    await press(editor()!, "Enter");
    await flush();
    expect(edit(session)).toMatchObject({ text: `${LINE}!`, spans: [{ start: LINE.length, end: LINE.length + 1, underline: true }] });
  });

  it("formats the whole line when it is picked but not being typed in, and pressing again takes the change away", async () => {
    const { session } = await onLine();
    await press(editor()!, "Enter");
    await flush();
    expect(editor()).toBeNull();
    const scroller = () => q(".pli-pdf-scroller", host);
    expect(await press(scroller(), "b", mod)).toBe(true);
    await flush();
    expect(edit(session)).toMatchObject({ text: LINE, bold: true });
    await press(scroller(), "X", modShift);
    await flush();
    expect(edit(session)).toMatchObject({ bold: true, strike: true });
    await press(scroller(), "\\", mod);
    await flush();
    expect(edit(session)).toBeUndefined();
    // not from a field elsewhere
    expect(await press(q("input[aria-label='Page number']", host), "b", mod)).toBe(false);
    await flush();
    expect(edit(session)).toBeUndefined();
  });

  it("does not turn pages or reload while typing: the alignment keys do nothing to a line of page text", async () => {
    const { session } = await onLine();
    for (const letter of ["L", "R", "E"]) expect(await press(editor()!, letter, modShift)).toBe(true);
    await flush();
    expect(session.doc.pages[0]!.rotate).toBe(0);
    expect(editor()!.textContent).toBe(LINE);
    expect(editor()!.style.textAlign).toBe("");
  });

  it("keeps the line being typed before Cmd or Ctrl+S saves it", async () => {
    const saved: Uint8Array[] = [];
    const { session } = await mountEditor(editPdf(), { props: { onSave: (bytes) => void saved.push(bytes) } });
    await chooseEdit();
    await tapPage(centre((await runOf(session, LINE)).box));
    await flush();
    await typeInField(editor()!, "Revenue held steady");
    expect(await press(editor()!, "s", { ctrlKey: true })).toBe(true);
    await act(async () => void (await new Promise((r) => setTimeout(r, 100))));
    await flush();
    expect(edit(session)!.text).toBe("Revenue held steady");
    expect(saved).toHaveLength(1);
    const text = (await (await openPdf(saved[0]!)).content.text("p:main:0")).runs.map((r) => r.text).join(" ");
    expect(text).toContain("Revenue held steady");
  });

  it("has the same formats in the bar and the Format menu, with their keys", async () => {
    const { session } = await onLine();
    await selectInTextField(editor()!, 0, 7);
    await click(byLabel("Strikethrough", bar()));
    expect(shown(editor()!)).toEqual(["Revenue:s", " grew by ten percent:"]);
    expect(byLabel("Underline", bar()).getAttribute("title")).toBe("Underline (Ctrl+U)");
    await press(editor()!, "Enter");
    await flush();
    await chooseMenu("Format", "Text", "Underline");
    await flush();
    expect(edit(session)).toMatchObject({ underline: true });
  });

  it("keeps what is waiting from needing the properties panel: undo, shrink to fit and warnings are in the bar", async () => {
    const { session } = await onLine();
    await typeInField(editor()!, `${LINE} and then a great deal more than the line had room for`);
    await act(async () => void (await new Promise((r) => setTimeout(r, 200))));
    await flush();
    await press(editor()!, "Enter");
    await flush();
    expect(document.querySelector(".pli-pdf-right")).toBeNull();
    expect(Number(q("[data-warnings]", bar()).dataset.warnings)).toBeGreaterThan(0);
    await click(q("[data-warnings]", bar()).closest("button")!);
    expect(document.querySelector(".pli-edit-warnings")!.textContent).toMatch(/wider/);
    await click(byLabel("Shrink to fit if too wide", bar()));
    await flush();
    expect(edit(session)!.fit).toBe("shrink");
    await click(byLabel("Keep original", bar()));
    expect(edit(session)).toBeUndefined();
  });

  it("keeps the bar on the line being retyped even when a text box was left selected", async () => {
    const m = await mountEditor(editPdf());
    await run(() => m.session.annots.add(P0, { type: "freetext", rect: { x: 300, y: 300, w: 160, h: 40 }, text: "left selected", style: { family: "Helvetica", size: 30, color: "#000000" } } as never));
    await flush();
    await chooseEdit();
    await tapPage(centre((await runOf(m.session, LINE)).box));
    await flush();
    expect(bar().getAttribute("data-target")).toBe("edit");
    await selectInTextField(editor()!, 0, 7);
    await click(byLabel("Bold", bar()));
    expect(shown(editor()!)).toEqual(["Revenue:b", " grew by ten percent:"]);
    expect((m.session.doc.pages[0]!.annots[0] as FreeTextAnnot).style.bold).toBeUndefined();
  });

  it("has a picture's actions in the bar, so the panel is not needed", async () => {
    const { session } = await mountEditor(editPdf());
    await chooseEdit();
    const image = (await session.content.images(session.doc.pages[0]!.id))[0]!;
    await tapPage(centre(image.box));
    await flush();
    expect(document.querySelector(".pli-pdf-right")).toBeNull();
    expect(bar().getAttribute("data-target")).toBe("picture");
    expect(byLabel("How a new picture fits", bar())).toBeTruthy();
    expect(qa("button", bar()).map((b) => b.textContent)).toEqual(expect.arrayContaining(["Replace picture…", "Delete picture"]));
    await click(byLabel("Delete picture", bar()));
    await flush();
    expect(session.doc.pages[0]!.edits).toMatchObject([{ type: "image", picture: null }]);
    await click(byLabel("Keep original", bar()));
    expect(session.doc.pages[0]!.edits ?? []).toHaveLength(0);
  });
});
