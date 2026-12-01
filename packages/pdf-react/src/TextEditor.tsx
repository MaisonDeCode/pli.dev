import { useRef, type ReactNode } from "react";
import { boxText, type AnnotController } from "./annotController";
import { LINE_HEIGHT, TEXT_PAD, textHeight } from "./annotSvg";
import { useController } from "./annotUi";
import { useStacks } from "./AnnotationLayer";
import type { PageContext } from "./extensions";
import { RichTextField } from "./RichTextField";
import { fileKey } from "./richEdit";

/**
 * The text box being typed in, as a field laid over the page in page space (so it is the size of the box on any zoom or
 * turn of the view). Typing grows the box; Escape, Ctrl/Cmd+Enter or clicking away finishes. A new box joins the document
 * only if it has text. The formatting keys work on the selection, or on what is typed next (see `richEdit.ts`).
 */
export function TextEditor({ ctx, c }: { ctx: PageContext; c: AnnotController }): ReactNode {
  useController(c);
  const e = c.editing;
  const stacks = useStacks(c.options.fonts, e ? [e.annot.style.family] : []);
  /** What the box looked like when it was opened: looking at it must not change it. */
  const opened = useRef<{ id: string; looks: string } | null>(null);
  if (!e || e.page !== ctx.page.id) {
    opened.current = null;
    return null;
  }
  const a = e.annot;
  const { rect, style } = a;
  // What is about to be typed shows in the formats chosen for it only once it is typed: until then, in an empty box, the field shows them.
  const value = boxText(a);
  const looks = JSON.stringify([a.text, a.style, a.spans]);
  if (opened.current?.id !== a.id) opened.current = { id: a.id, looks };
  const empty = value.text === "" ? { ...value.base, ...e.typing } : value.base;
  return (
    <RichTextField
      editKey={a.id}
      value={value}
      selection={e.selection}
      multiline
      label="Text box"
      className="pli-pdf-text-editor"
      spellCheck
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: Math.max(rect.h, textHeight(1, style.size)),
        padding: TEXT_PAD,
        fontFamily: stacks(style.family),
        fontSize: style.size,
        lineHeight: LINE_HEIGHT,
        fontWeight: empty.bold ? 700 : 400,
        fontStyle: empty.italic ? "italic" : "normal",
        color: style.color,
        textAlign: style.align ?? "left",
        background: a.fill ?? "rgb(255 255 255 / 0.6)",
        border: a.stroke && a.stroke.width > 0 ? `${a.stroke.width}px ${a.stroke.dash?.length ? "dashed" : "solid"} ${a.stroke.color}` : "none",
      }}
      onDrawn={(el) => {
        // Taller lines (more of them, or wider letters that wrap sooner) make the box taller, once it has been changed.
        const now = c.editing?.annot;
        if (!now || now.id !== a.id || JSON.stringify([now.text, now.style, now.spans]) === opened.current?.looks) return;
        const need = Math.ceil(el.scrollHeight);
        if (need > now.rect.h + 0.5) c.editText({ rect: { ...now.rect, h: need } });
      }}
      onInput={(text, caret) => c.typeText(text, caret)}
      onSelect={(selection) => c.selectText(selection)}
      onFormat={(command) => c.formatText(command)}
      onRestore={(restored, selection) => c.restoreText(restored, selection)}
      onBlur={() => c.finishEdit()}
      onKeyDown={(ev) => {
        const file = fileKey(ev);
        if (file || ev.key === "Escape" || (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey))) {
          // Ctrl/Cmd+S and P are the editor's: the browser would save or print the web page.
          ev.preventDefault();
          const root = ev.currentTarget.closest(".pli-pdf");
          c.finishEdit();
          if (file) c.view?.fileCommand(file);
          // The field is gone: without somewhere to go, focus falls to the page body, where the editor's keys (the formats
          // for the box just written, undo, save) are not heard.
          setTimeout(() => {
            const active = document.activeElement;
            if (!active || active === document.body) root?.querySelector<HTMLElement>(".pli-pdf-scroller")?.focus({ preventScroll: true });
          }, 0);
        }
      }}
    />
  );
}
