import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { textSegments, type PageEdit, type RichText } from "@pli.dev/pdf";
import { useStacks } from "./AnnotationLayer";
import { editText, styleOfEdit, type EditController } from "./editController";
import { decoration, fileKey } from "./richEdit";
import { RichTextField } from "./RichTextField";
import { grow, shrinkScale, type EditImage, type EditRun, type PageContent } from "./editGeometry";
import type { PageContext } from "./extensions";
import { textWidth } from "./PageView";
import { useStore } from "./store";

/**
 * What the Edit tool draws on a page, in three layers:
 * - `EditPreviewLayer` (SVG, always): the changes waiting for the save, as they will look: a white box over the old text or
 *   picture and the new text or picture on it. The saved file is the truth; this is a preview, drawn with the browser's font.
 * - `EditToolOverlay` (SVG, while the tool is on): a box round every piece of text and every picture, brighter under the pointer.
 * - `EditDomLayer` (HTML, always): the in-place editor, and the reason a piece of text cannot be edited.
 */

type TextEdit = Extract<PageEdit, { type: "text" }>;
type ImageEdit = Extract<PageEdit, { type: "image" }>;

const WHITE = "#ffffff";
const NOTHING: PageContent = { runs: [], images: [] };

/** How wide a text with formatted parts is, near enough: bold letters are a little wider. */
function richWidth(value: RichText, size: number): number {
  const segments = textSegments(value.text, value.base, value.spans);
  return segments.reduce((sum, s) => sum + textWidth(s.text, size) * (s.bold ? 1.06 : 1), 0);
}

/** The new text of a run, drawn at the old one's baseline. */
function NewText({ run, value, looks, stacks, scale, still }: { run: EditRun; value: RichText; looks: ReturnType<EditController["looks"]>; stacks: (f: string) => string; scale: number; still?: boolean }) {
  if (value.text === "") return null;
  const squeeze = looks.fit === "shrink" ? shrinkScale(richWidth(value, looks.size), run.length) : 1;
  const [x, y] = run.origin;
  return (
    <text
      className={still ? "pli-pdf-thumb-new" : "pli-edit-new"}
      transform={`translate(${x} ${y})${run.angle ? ` rotate(${Math.round(run.angle * 100) / 100})` : ""}${squeeze !== 1 ? ` scale(${Math.round(squeeze * 1000) / 1000} 1)` : ""}`}
      x={0}
      y={0}
      fill={looks.color}
      fontFamily={stacks(looks.family)}
      fontSize={looks.size}
      style={{ whiteSpace: "pre" }}
      data-scale={scale}
    >
      {textSegments(value.text, value.base, value.spans).map((s) => (
        <tspan key={s.start} fontWeight={s.bold ? 700 : 400} fontStyle={s.italic ? "italic" : "normal"} textDecoration={decoration(s)}>
          {s.text}
        </tspan>
      ))}
    </text>
  );
}

function PicturePreview({ edit, image, still }: { edit: ImageEdit; image: EditImage; still?: boolean }) {
  const b = image.box;
  return (
    <g className={still ? "pli-pdf-thumb-picture" : "pli-edit-picture"} data-edit={still ? undefined : edit.id} data-thumb-edit={still ? edit.id : undefined}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={WHITE} />
      {edit.picture && <image href={edit.picture.src} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio={edit.fit === "stretch" ? "none" : "xMidYMid meet"} />}
    </g>
  );
}

type Change = TextEdit | ImageEdit;

const changesOf = (edits: readonly PageEdit[] | undefined): Change[] => (edits ?? []).filter((e): e is Change => e.type === "text" || e.type === "image");

/** The families the new text of a page is set in. */
const familiesOf = (edits: readonly Change[], content: PageContent): string[] =>
  edits.flatMap((e) => {
    if (e.type !== "text") return [];
    const family = e.family ?? content.runs.find((r) => r.id === e.run)?.font.family;
    return family ? [family] : [];
  });

/** The changes of a page as they will look. `still` is for a thumbnail: no marks to find them by. */
function Changes({ edits, content, c, stacks, scale, skipRun, still }: { edits: readonly Change[]; content: PageContent; c: EditController; stacks: (f: string) => string; scale: number; skipRun?: string | null; still?: boolean }) {
  return edits.map((e) => {
    if (e.type === "image") {
      const image = content.images.find((i) => i.id === e.target);
      return image ? <PicturePreview key={e.id} edit={e} image={image} still={still} /> : null;
    }
    const run = content.runs.find((r) => r.id === e.run);
    if (!run || run.id === skipRun) return null;
    const b = grow(run.box, 1);
    return (
      <g key={e.id} className={still ? "pli-pdf-thumb-text" : "pli-edit-text"} data-edit={still ? undefined : e.id} data-thumb-edit={still ? e.id : undefined}>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={WHITE} />
        <NewText run={run} value={editText(run, e.text, styleOfEdit(e))} looks={c.looks(run, e)} stacks={stacks} scale={scale} still={still} />
      </g>
    );
  });
}

/** The changes waiting for the save, drawn on the page they belong to. */
export function EditPreviewLayer({ ctx, c }: { ctx: PageContext; c: EditController }): ReactNode {
  useStore(c);
  const page = ctx.session.doc.pages.find((p) => p.id === ctx.page.id) ?? ctx.page;
  const edits = changesOf(page.edits);
  const pending = edits.length > 0;
  useEffect(() => {
    if (pending) c.load(page.id);
  }, [c, page.id, pending]);
  // Pages nobody edited are not read for this.
  const content = pending ? c.content(page.id) : NOTHING;
  const editingRun = c.editing?.page === page.id ? c.editing.run.id : null;
  const stacks = useStacks(c.options.fonts, familiesOf(edits, content));
  if (!pending) return null;
  return (
    <g className="pli-edit-preview" data-page={page.id}>
      <Changes edits={edits} content={content} c={c} stacks={stacks} scale={ctx.scale} skipRun={editingRun} />
    </g>
  );
}

/** The same changes on a thumbnail. It redraws when its page's changes or what was read of the page does, not on every move. */
export function ThumbEdits({ ctx, c }: { ctx: PageContext; c: EditController }): ReactNode {
  const { page } = ctx;
  const edits = changesOf(page.edits);
  const pending = edits.length > 0;
  const read = () => (pending ? c.peek(page.id) : NOTHING);
  const content = useSyncExternalStore(c.subscribe, read, read);
  useEffect(() => {
    if (pending) c.load(page.id);
  }, [c, page.id, pending]);
  const stacks = useStacks(c.options.fonts, familiesOf(edits, content));
  return pending ? <Changes edits={edits} content={content} c={c} stacks={stacks} scale={ctx.scale} still /> : null;
}

/** Boxes round what the tool can change: faint for everything, strong under the pointer, grey when it cannot be edited. */
export function EditToolOverlay({ ctx, c }: { ctx: PageContext; c: EditController }): ReactNode {
  useStore(c);
  useEffect(() => {
    c.load(ctx.page.id);
  }, [c, ctx.page.id]);
  const content = c.content(ctx.page.id);
  const px = 1 / ctx.scale;
  const hover = c.hover?.page === ctx.page.id ? c.hover : null;
  const sel = c.selected?.page === ctx.page.id ? c.selected : null;
  const editingRun = c.editing?.page === ctx.page.id ? c.editing.run.id : null;
  return (
    <g className="pli-edit-boxes" data-page={ctx.page.id}>
      {content.images.map((i) => (
        <rect
          key={i.id}
          className="pli-edit-box pli-edit-image"
          data-image={i.id}
          data-hover={hover?.kind === "image" && hover.id === i.id ? "" : undefined}
          data-selected={sel?.kind === "image" && sel.id === i.id ? "" : undefined}
          x={i.box.x}
          y={i.box.y}
          width={i.box.w}
          height={i.box.h}
          strokeWidth={1.5 * px}
        />
      ))}
      {content.runs.map((r) =>
        r.id === editingRun ? null : (
          <rect
            key={r.id}
            className="pli-edit-box pli-edit-run"
            data-run={r.id}
            data-locked={r.editable ? undefined : ""}
            data-hover={hover?.kind === "run" && hover.id === r.id ? "" : undefined}
            data-selected={sel?.kind === "run" && sel.id === r.id ? "" : undefined}
            x={r.box.x - 1}
            y={r.box.y - 1}
            width={r.box.w + 2}
            height={r.box.h + 2}
            strokeWidth={1 * px}
          />
        ),
      )}
    </g>
  );
}

/** Puts the keyboard focus back on the piece of text that was being edited, so the keyboard can go on to the next. */
function refocus(root: Element | null, runId: string) {
  // Only when the focus has nowhere to be: it must not be taken from something the person has gone on to (another editor).
  const active = document.activeElement;
  if (active && active !== document.body) return;
  const el = [...(root?.querySelectorAll<HTMLElement>(".pli-edit-hit") ?? [])].find((e) => e.dataset.run === runId);
  el?.focus({ preventScroll: true });
}

/**
 * The keyboard's way to the same things the pointer clicks: every piece of text and every picture of the page is a transparent
 * button in reading order (Tab and Shift with Tab walk them, Enter or Space opens the editor on text or selects a picture),
 * laid exactly over it. Only while the tool is on. A screen reader hears what each one is.
 */
function KeyboardTargets({ ctx, c }: { ctx: PageContext; c: EditController }): ReactNode {
  const content = c.content(ctx.page.id);
  const editing = c.editing?.page === ctx.page.id ? c.editing.run.id : null;
  const px = 1 / ctx.scale;
  return (
    <div className="pli-edit-hits" role="group" aria-label={`Text and pictures on page ${ctx.index + 1}`}>
      {content.runs.map((r) =>
        r.id === editing ? null : (
          <div
            key={r.id}
            className="pli-edit-hit"
            role="button"
            tabIndex={0}
            data-run={r.id}
            aria-label={r.editable ? `Edit text: ${r.text}` : `Text that cannot be edited: ${r.text}`}
            aria-disabled={r.editable ? undefined : true}
            aria-description={r.editable ? undefined : r.reason}
            style={{ left: r.box.x - 1, top: r.box.y - 1, width: r.box.w + 2, height: r.box.h + 2, ["--px" as string]: px }}
            onFocus={() => c.point({ page: ctx.page.id, kind: "run", id: r.id })}
            onBlur={() => c.point(null)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              e.stopPropagation();
              if (r.editable) c.beginEdit(ctx.page.id, r);
              else c.selectRun(ctx.page.id, r);
            }}
          />
        ),
      )}
      {content.images.map((i, n) => (
        <div
          key={i.id}
          className="pli-edit-hit"
          role="button"
          tabIndex={0}
          data-image={i.id}
          aria-label={`Picture ${n + 1}: choose to replace or delete it`}
          style={{ left: i.box.x, top: i.box.y, width: i.box.w, height: i.box.h, ["--px" as string]: px }}
          onFocus={() => c.point({ page: ctx.page.id, kind: "image", id: i.id })}
          onBlur={() => c.point(null)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.stopPropagation();
            c.selectImage(ctx.page.id, i.id);
          }}
        />
      ))}
    </div>
  );
}

/** The editor for the run being typed in, the reason for a run that cannot be edited, and the keyboard's targets. */
export function EditDomLayer({ ctx, c }: { ctx: PageContext; c: EditController }): ReactNode {
  useStore(c);
  const e = c.editing && c.editing.page === ctx.page.id ? c.editing : null;
  const stacks = useStacks(c.options.fonts, e ? [c.looks(e.run, e.style).family] : []);

  // The reason, for text that cannot be edited: under the pointer, or else what was clicked.
  const lockedRun = (t: { page: string; kind: string; id: string } | null) => {
    const r = c.active && t && t.page === ctx.page.id && t.kind === "run" ? c.run(ctx.page.id, t.id) : undefined;
    return r && !r.editable ? r : undefined;
  };
  const locked = lockedRun(c.hover) ?? lockedRun(c.selected);
  const tip =
    locked ? (
      <div className="pli-edit-tip" role="tooltip" id={`pli-edit-tip-${ctx.page.id}`} style={{ left: locked.box.x, top: locked.box.y + locked.box.h + 4 / ctx.scale, fontSize: 12 / ctx.scale, padding: `${3 / ctx.scale}px ${6 / ctx.scale}px`, maxWidth: 260 / ctx.scale }}>
        {locked.reason ?? "This text cannot be edited."}
      </div>
    ) : null;

  const targets = c.active && !c.readOnly ? <KeyboardTargets ctx={ctx} c={c} /> : null;
  if (!e)
    return (
      <>
        {targets}
        {tip}
      </>
    );
  const looks = c.looks(e.run, e.style);
  const value = editText(e.run, e.text, e.style);
  const empty = value.text === "" ? { ...value.base, ...e.typing } : value.base;
  const frame = c.frame(e.run, e.style, richWidth(value, looks.size) + looks.size * 0.5);
  return (
    <>
      {targets}
      <RichTextField
        key={e.run.id}
        editKey={`${e.page}:${e.run.id}`}
        value={value}
        selection={e.selection}
        label="New text"
        className="pli-edit-editor"
        spellCheck
        data={{ "data-run": e.run.id }}
        style={{
          left: frame.left,
          top: frame.top,
          width: frame.width,
          height: frame.height,
          transform: frame.transform,
          fontFamily: stacks(looks.family),
          fontSize: looks.size,
          lineHeight: `${frame.height}px`,
          fontWeight: empty.bold ? 700 : 400,
          fontStyle: empty.italic ? "italic" : "normal",
          color: looks.color,
        }}
        onInput={(text, caret) => c.setText(text, caret)}
        onSelect={(selection) => c.selectText(selection)}
        onFormat={(command) => c.formatText(command)}
        onRestore={(restored, selection) => c.restoreText(restored, selection)}
        // Only the field that is still the one being typed in finishes the typing (one that was replaced is not).
        onBlur={() => c.editing?.run.id === e.run.id && void c.commit()}
        onKeyDown={(ev) => {
          const file = fileKey(ev);
          if (file) {
            // What is being typed is kept first, so that the saved or printed file has it.
            ev.preventDefault();
            const [id, from] = [e.run.id, ev.currentTarget.closest(".pli-pdf")];
            void c.commit().then(() => c.view?.fileCommand(file));
            requestAnimationFrame(() => refocus(from, id));
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            const [id, from] = [e.run.id, ev.currentTarget.closest(".pli-pdf")];
            c.cancel();
            requestAnimationFrame(() => refocus(from, id));
          } else if (ev.key === "Enter" && !ev.nativeEvent.isComposing) {
            ev.preventDefault();
            const [id, from] = [e.run.id, ev.currentTarget.closest(".pli-pdf")];
            void c.commit();
            requestAnimationFrame(() => refocus(from, id));
          }
        }}
      />
      {tip}
    </>
  );
}
