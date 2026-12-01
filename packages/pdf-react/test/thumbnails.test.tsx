// @vitest-environment jsdom
// Thumbnails show the page as it is now: what was done to it is drawn over the picture of the file's page.
import { describe, expect, it } from "vitest";
import { act } from "react";
import { openPdf, type PdfOp, type PdfSession } from "@pli.dev/pdf";
import { PdfEditor, THUMB_REFRESH_MS } from "../src";
import { fakeRenderer, testSession } from "../src/testing";
import { chooseMenu, flush, key, q, qa, render, run } from "./harness";
import { centre, chooseEdit, editPdf, editor, runOf, tap, typeIn, useEditHost, viewport } from "./editHarness";
import { fixture } from "./formsHarness";

useEditHost();

/** Past the pause a thumbnail takes between two redraws. */
const settle = async () => {
  await act(async () => void (await new Promise((r) => setTimeout(r, THUMB_REFRESH_MS + 40))));
  await flush();
};

const thumbs = () => qa(".pli-pdf-thumb");
const thumb = (n = 0) => thumbs()[n]!;
const inThumb = (n: number, selector: string) => [...thumb(n).querySelectorAll<HTMLElement>(selector)];

async function editorOn(session: PdfSession, props: Record<string, unknown> = {}) {
  const renderer = fakeRenderer({ pages: session.doc.sources.find((s) => s.id === "main")?.pages ?? session.doc.pages.length });
  await render(<PdfEditor session={session} renderer={renderer} viewport={viewport} defaultZoom={1} annotations={{ storageKey: "" }} {...props} />);
  await flush();
  return renderer;
}

const textBox = (text: string) => ({ type: "freetext", rect: { x: 100, y: 100, w: 200, h: 40 }, text, style: { family: "Helvetica", size: 14, color: "#000000" } });

describe("thumbnails show what was done to the page", () => {
  it("draws annotations and highlights, and follows a change, undo and redo", async () => {
    const session = testSession({ pages: 3 });
    await editorOn(session);
    const page = session.doc.pages[0]!.id;
    expect(inThumb(0, "[data-thumb-annot]")).toHaveLength(0);
    const id = await run(() => session.annots.add(page, textBox("Seen in small") as never));
    await run(() => session.annots.addHighlight(page, [{ x: 20, y: 20, w: 80, h: 12 }]));
    await settle();
    expect(inThumb(0, "[data-thumb-annot]")).toHaveLength(2);
    expect(thumb(0).textContent).toContain("Seen in small");
    // highlights multiply with the paper, as on the page
    expect(inThumb(0, ".pli-pdf-thumb-blend [data-thumb-type=highlight]")).toHaveLength(1);
    // the other pages are untouched
    expect(inThumb(1, "[data-thumb-annot]")).toHaveLength(0);

    await run(() => session.annots.setText(id, "Changed words"));
    await settle();
    expect(thumb(0).textContent).toContain("Changed words");
    expect(thumb(0).textContent).not.toContain("Seen in small");

    await run(() => session.undo());
    await settle();
    expect(thumb(0).textContent).toContain("Seen in small");
    await run(() => session.redo());
    await settle();
    expect(thumb(0).textContent).toContain("Changed words");

    await run(() => session.annots.remove([id]));
    await settle();
    expect(thumb(0).textContent).not.toContain("Changed words");
  });

  it("draws the copies without the marks the editor finds things by, and shares no ids with the page", async () => {
    const session = testSession({ pages: 1 });
    await editorOn(session);
    const page = session.doc.pages[0]!.id;
    await run(() => session.annots.add(page, textBox("Once") as never));
    await run(() => session.annots.add(page, { type: "redact", rects: [{ x: 10, y: 10, w: 40, h: 12 }] } as never));
    await settle();
    expect(inThumb(0, "[data-annot], [data-type], .pli-pdf-annot, .pli-pdf-selection")).toHaveLength(0);
    expect(inThumb(0, "[data-thumb-annot]")).toHaveLength(2);
    const ids = qa("svg [id]").map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    // nothing in a thumbnail can be typed in or focused
    expect(inThumb(0, "input, textarea, select, button, [contenteditable], [tabindex]")).toHaveLength(0);
  });

  it("does not render the page's picture again for a change drawn over it, and leaves other pages' layers alone", async () => {
    const session = testSession({ pages: 3 });
    const drawn: string[] = [];
    const renderer = await editorOn(session, { thumbnailOverlay: (ctx: { page: { id: string } }) => (drawn.push(ctx.page.id), null) });
    await settle();
    // The pictures of the thumbnails are the small renders (the page view draws at the zoom, and scrolls to what is selected).
    const small = () => renderer.stats.renders.filter((r) => r.scale < 0.3).length;
    const renders = small();
    expect(renders).toBe(3);
    drawn.length = 0;
    await run(() => session.annots.add(session.doc.pages[1]!.id, textBox("Only here") as never));
    await settle();
    expect([...new Set(drawn)]).toEqual([session.doc.pages[1]!.id]);
    expect(small()).toBe(renders);
  });

  it("redraws a few times, not on every keystroke, while changes keep coming", async () => {
    const session = testSession({ pages: 1 });
    const drawn: number[] = [];
    await editorOn(session, { thumbnailOverlay: () => (drawn.push(Date.now()), null) });
    const id = await run(() => session.annots.add(session.doc.pages[0]!.id, textBox("") as never));
    await settle();
    drawn.length = 0;
    const text = "a sentence typed quickly";
    for (let i = 1; i <= text.length; i++) await run(() => session.annots.setText(id, text.slice(0, i), { merge: true }));
    expect(drawn.length).toBeLessThan(6);
    await settle();
    // and it ends on the last of them
    expect(thumb(0).textContent).toContain(text);
  });

  it("shows retyped page text and a deleted picture, and undo takes them off", async () => {
    const session = await openPdf(editPdf(), { name: "edit.pdf" });
    await editorOn(session);
    await chooseEdit();
    const r = await runOf(session, "Quarterly report");
    await tap(centre(r.box));
    await flush();
    await typeIn(editor()!, "Annual summary");
    // not yet kept: the thumbnail shows the document, which has not changed
    await settle();
    expect(thumb(0).textContent).not.toContain("Annual summary");
    await key(editor()!, "Enter");
    await settle();
    expect(inThumb(0, "[data-thumb-edit]")).toHaveLength(1);
    expect(thumb(0).textContent).toContain("Annual summary");

    const picture = (await session.content.images(session.doc.pages[0]!.id))[0]!;
    await act(async () => void (await session.content.replaceImage(picture.id, null, { page: session.doc.pages[0]!.id })));
    await settle();
    expect(inThumb(0, ".pli-pdf-thumb-picture rect")).toHaveLength(1);

    await run(() => session.undo());
    await run(() => session.undo());
    await settle();
    expect(inThumb(0, "[data-thumb-edit]")).toHaveLength(0);
    expect(thumb(0).textContent).not.toContain("Annual summary");
  });

  it("reads and draws the changes of a document that already has them when the thumbnails appear", async () => {
    const session = await openPdf(editPdf(), { name: "edit.pdf" });
    const r = await runOf(session, "Quarterly report");
    await session.content.replaceText(r.id, "Before it was shown");
    await editorOn(session);
    await settle();
    expect(thumb(0).textContent).toContain("Before it was shown");
  });

  it("shows an applied redaction, on the thumbnail and on the page", async () => {
    const session = testSession({ pages: 1 });
    await editorOn(session);
    await run(() => session.content.markRedaction(session.doc.pages[0]!.id, [{ x: 50, y: 60, w: 100, h: 20 }], { fill: "#000000", overlay: "REMOVED" }));
    await run(() => session.content.applyRedactions());
    await settle();
    expect(session.doc.pages[0]!.annots).toHaveLength(0);
    for (const where of [thumb(0), q(".pli-pdf-page")]) {
      const box = where.querySelector("[data-applied] rect")!;
      expect(box, where.className).not.toBeNull();
      expect(box.getAttribute("fill")).toBe("#000000");
      expect(where.querySelector("[data-applied] text")!.textContent).toBe("REMOVED");
    }
    await run(() => session.undo());
    await settle();
    expect(thumb(0).querySelector("[data-applied]")).toBeNull();
  });

  it("shows what form fields hold", async () => {
    const session = await openPdf(fixture("forms-basic"));
    await editorOn(session);
    const field = (name: string) => thumb(0).querySelector(`[data-thumb-field="${name}"]`)!;
    expect(field("agree").querySelector("path")).toBeNull();
    await run(() => session.forms.setValue(session.forms.byName("agree")!.id, true));
    await run(() => session.forms.setValue(session.forms.byName("name")!.id, "Robin"));
    await settle();
    expect(field("agree").querySelector("path")).not.toBeNull();
    expect(field("name").textContent).toBe("Robin");
    await run(() => session.undo());
    await settle();
    expect(field("name").textContent).not.toBe("Robin");
  });

  it("follows a turned page and a change that arrives from someone else", async () => {
    const mine = testSession({ pages: 2 });
    const theirs = testSession({ pages: 2 });
    await editorOn(mine);
    const sent: PdfOp[] = [];
    theirs.subscribe((event) => void sent.push(...event.ops));
    theirs.annots.add(theirs.doc.pages[1]!.id, textBox("From someone else") as never);
    await run(() => mine.transact(sent, { origin: "remote" }));
    await settle();
    expect(thumb(1).textContent).toContain("From someone else");
    expect(mine.canUndo).toBe(false);

    sent.length = 0;
    theirs.pages.rotate([theirs.doc.pages[1]!.id], 90);
    await run(() => mine.transact(sent, { origin: "remote" }));
    await settle();
    const page = thumb(1).querySelector<HTMLElement>(".pli-pdf-thumb-page")!;
    expect(page.dataset.rotation).toBe("90");
    expect(page.querySelector<SVGElement>(".pli-pdf-thumb-layer:not(.pli-pdf-thumb-blend)")!.style.transform).toContain("rotate(90deg)");
    expect(page.textContent).toContain("From someone else");
  });

  it("draws them in the Organise pages view too", async () => {
    const session = testSession({ pages: 2 });
    await editorOn(session);
    await run(() => session.annots.add(session.doc.pages[0]!.id, textBox("On the grid") as never));
    await chooseMenu("View", "Organise pages…");
    await settle();
    expect(q(".pli-pdf-organise").textContent).toContain("On the grid");
  });

  it("does not call a blank page Blank once something is on it", async () => {
    const session = testSession({ pages: 1 });
    await editorOn(session);
    const added = await run(() => session.pages.insertBlank(session.doc.pages[0]!.id));
    await settle();
    expect(thumb(1).querySelector(".pli-pdf-thumb-blank")).not.toBeNull();
    await run(() => session.annots.add(added, textBox("Not blank") as never));
    await settle();
    expect(thumb(1).querySelector(".pli-pdf-thumb-blank")).toBeNull();
    expect(thumb(1).textContent).toContain("Not blank");
  });
});
