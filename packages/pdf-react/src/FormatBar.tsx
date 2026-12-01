/**
 * The text format bar: font, size, bold, italic, underline, strikethrough, text colour, fill, alignment and border of what is
 * being written. It is the row Docs shows under its menus, and like it, it stays where it is whenever the file can be
 * edited: a bar that came and went would push the page about under the pointer. What it holds follows what is picked:
 *
 * - a text box (an annotation) is selected or being typed in, or the Text box tool is on (the next box gets the choices);
 * - the Edit text tool has a piece of the page's text selected (the file's text has no fill, border or alignment of its own
 *   to set; with it, what to do when the new text is too wide, what a save would warn about, and the way back);
 * - the Edit text tool has a picture selected (replace it, take it out, keep the original);
 * - nothing: the format buttons wait, greyed.
 *
 * The controls are the shared ones (`FontPicker`, `ColorPicker`) and every change goes through the same controller commands
 * as the properties panel, so each is one step of undo.
 */
import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Bar as ToolBar, ColorPicker, Dropdown, FilePickerContext, FontPicker, Icons, MenuList, keepFocus, type MenuEntry } from "@pli.dev/react";
import { TEXT_MARKS, type FreeTextAnnot, type TextMark, type TextStyle } from "@pli.dev/pdf";
import type { AnnotController } from "./annotController";
import { colorOf, fillOf, widthOf, withFill, withText, withWidth } from "./annotProps";
import type { EditController, EditStyle } from "./editController";
import { styleOfEdit } from "./editController";
import { useSessionRevision } from "./hooks";
import { PdfIcons as I } from "./icons";
import { ReplacePicture } from "./EditPanel";
import { CLEAR_KEYS, FONT_SIZES, MARK_KEYS, MARK_LABELS, nextSize } from "./richEdit";

const WIDTHS = [0, 0.5, 1, 2, 3, 4, 6, 8];
const STANDARD_FAMILIES = ["Helvetica", "Times", "Courier"];

const marksOf = (on: (mark: TextMark) => boolean): Record<TextMark, boolean> => Object.fromEntries(TEXT_MARKS.map((mark) => [mark, on(mark)])) as Record<TextMark, boolean>;

/** The letter each format button shows. */
const MARK_FACES: Record<TextMark, ReactNode> = { bold: <strong>B</strong>, italic: <em>I</em>, underline: <u>U</u>, strike: <s>S</s> };

/** What the bar is about now. */
interface Target {
  /** Where the choices go: a box's text, or the page's text. */
  kind: "box" | "edit";
  family: string;
  size: number;
  /** Whether each format shows as on, for the selection or what is typed next. */
  marks: Record<TextMark, boolean>;
  color: string;
  mixedFont?: boolean;
  align?: "left" | "center" | "right";
  fill?: string;
  width?: number;
  setText(patch: Partial<TextStyle>): void;
  toggle(mark: TextMark): void;
  clear(): void;
  setFill?(color: string | undefined): void;
  setWidth?(width: number): void;
}

function boxTarget(c: AnnotController): Target | null {
  if (c.readOnly) return null;
  const editing = c.editing?.annot;
  const selected = c.selected;
  const boxes = editing ? [editing] : selected.length > 0 && selected.every((a): a is FreeTextAnnot => a.type === "freetext" && !a.locked) ? selected : [];
  if (boxes.length > 0) {
    const first = boxes[0]!;
    const ids = boxes.map((b) => b.id);
    const style = first.style;
    return {
      kind: "box",
      family: style.family,
      size: style.size,
      marks: marksOf((mark) => c.textMarkOn(mark)),
      toggle: (mark) => void c.toggleTextStyle(mark),
      clear: () => void c.clearTextFormatting(),
      color: colorOf(first) ?? "#000000",
      mixedFont: boxes.some((b) => b.style.family !== style.family),
      align: style.align ?? "left",
      fill: fillOf(first),
      width: widthOf(first) ?? 0,
      setText: (patch) => (editing ? c.editText({ style: { ...editing.style, ...patch } as TextStyle }) : c.patch(ids, (a) => withText(a, patch), "text")),
      setFill: (color) => (editing ? c.editText({ fill: color } as Partial<FreeTextAnnot>) : c.patch(ids, () => withFill(color), "fill")),
      setWidth: (w) => (editing ? c.editText({ stroke: w > 0 ? { color: editing.stroke?.color ?? style.color, ...editing.stroke, width: w } : undefined } as Partial<FreeTextAnnot>) : c.patch(ids, (a) => withWidth(a, w), "width")),
    };
  }
  // The Text box tool is on and nothing is selected: the choices are for the next box.
  if (c.toolId === "text") {
    const s = c.style("text");
    return {
      kind: "box",
      family: s.family,
      size: s.size,
      marks: marksOf((mark) => !!s[mark]),
      toggle: (mark) => c.setStyle("text", { [mark]: !s[mark] }),
      clear: () => c.setStyle("text", { bold: false, italic: false, underline: false, strike: false }),
      color: s.color,
      align: s.align,
      fill: s.fill,
      width: s.width,
      setText: (patch) => c.setStyle("text", { ...(patch.family ? { family: patch.family } : {}), ...(patch.size ? { size: patch.size } : {}), ...(patch.color ? { color: patch.color } : {}), ...(patch.align ? { align: patch.align } : {}) }),
      setFill: (color) => c.setStyle("text", { fill: color }),
      setWidth: (w) => c.setStyle("text", { width: w }),
    };
  }
  return null;
}

function editTarget(e: EditController): Target | null {
  if (e.readOnly || !e.active || e.selected?.kind !== "run") return null;
  const run = e.run(e.selected.page, e.selected.id);
  if (!run || !run.editable) return null;
  const pending = e.textEdit(e.selected.page, run.id);
  const style: EditStyle = e.editing && e.editing.run.id === run.id ? e.editing.style : styleOfEdit(pending);
  const looks = e.looks(run, style);
  return {
    kind: "edit",
    family: looks.family,
    size: looks.size,
    marks: marksOf((mark) => e.textMarkOn(mark)),
    toggle: (mark) => void e.toggleTextStyle(mark),
    clear: () => void e.clearTextFormatting(),
    color: looks.color,
    setText: (patch) => void e.setStyle({ ...(patch.family !== undefined ? { family: patch.family } : {}), ...(patch.size !== undefined ? { size: patch.size } : {}), ...(patch.color !== undefined ? { color: patch.color } : {}) }),
  };
}

/** The size box with its two step buttons (Docs has the same). */
function SizeBox({ value, onApply }: { value: number; onApply: (size: number) => void }) {
  const [text, setText] = useState(String(Math.round(value * 100) / 100));
  useEffect(() => setText(String(Math.round(value * 100) / 100)), [value]);
  const apply = (n: number) => {
    if (Number.isFinite(n) && n >= 4 && n <= 200) onApply(Math.round(n * 2) / 2);
    else setText(String(Math.round(value * 100) / 100));
  };
  const step = (dir: 1 | -1) => {
    const next = dir > 0 ? FONT_SIZES.find((s) => s > value + 0.01) : [...FONT_SIZES].reverse().find((s) => s < value - 0.01);
    if (next) apply(next);
  };
  return (
    <div className="pli-size" role="group" aria-label="Font size">
      <button type="button" className="pli-tool" aria-label="Decrease font size" title="Decrease font size" onMouseDown={keepFocus} onClick={() => step(-1)}>
        {Icons.minus}
      </button>
      <input
        className="pli-size-input"
        aria-label="Font size"
        title="Font size"
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== "" && Number(text) !== value && apply(Number(text))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            apply(Number(text));
          }
        }}
      />
      <button type="button" className="pli-tool" aria-label="Increase font size" title="Increase font size" onMouseDown={keepFocus} onClick={() => step(1)}>
        {Icons.plus}
      </button>
    </div>
  );
}

function Toggle({ label, shortcut, on, disabled, onClick, children }: { label: string; shortcut?: string; on: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="pli-tool pli-pdf-tool" aria-label={label} title={shortcut ? `${label} (${shortcut})` : label} aria-pressed={on} disabled={disabled} onMouseDown={keepFocus} onClick={onClick}>
      {children}
    </button>
  );
}

/**
 * What the bar is about now, or null. What the Edit tool has picked comes first: a text box can still be selected from
 * before the tool was chosen, and the bar must be about the text the person is working on.
 */
export const formatTarget = (annot: AnnotController | null, edit: EditController | null): Target | null => {
  if (edit && edit.active && edit.selected) return editTarget(edit);
  return (annot && boxTarget(annot)) || (edit && editTarget(edit)) || null;
};

/** Format > Text, Align and Border width: the same choices as the bar, on the same target (disabled when there is no text to format). */
export function formatMenu(annot: AnnotController | null, edit: EditController | null): MenuEntry[] {
  const t = formatTarget(annot, edit);
  const off = !t;
  const bigger = (dir: 1 | -1) => () => {
    if (!t) return;
    const next = nextSize(t.size, dir);
    if (next) t.setText({ size: next });
  };
  return [
    {
      label: "Text",
      items: [
        ...TEXT_MARKS.map((mark) => ({ label: MARK_LABELS[mark], shortcut: MARK_KEYS[mark], checked: !!t?.marks[mark], disabled: off, onSelect: () => t?.toggle(mark) })),
        { label: "Clear formatting", shortcut: CLEAR_KEYS, disabled: off, onSelect: () => t?.clear() },
        "separator",
        { label: "Increase font size", disabled: off, onSelect: bigger(1) },
        { label: "Decrease font size", disabled: off, onSelect: bigger(-1) },
      ],
    },
    { label: "Align text", disabled: !t?.align, items: (["left", "center", "right"] as const).map((al) => ({ label: al[0]!.toUpperCase() + al.slice(1), checked: t?.align === al, onSelect: () => t?.setText({ align: al }) })) },
    { label: "Border width", disabled: !t?.setWidth, items: WIDTHS.map((w) => ({ label: w === 0 ? "No border" : `${w} pt`, checked: (t?.width ?? 0) === w, onSelect: () => t?.setWidth?.(w) })) },
  ];
}

/** The bar. Renders nothing where there is no text to write: a read-only viewer, or tools without the text box and the Edit tool. */
export function FormatBar({ annot, edit }: { annot: AnnotController | null; edit: EditController | null }) {
  return annot || edit ? <Bar annot={annot} edit={edit} /> : null;
}

/** The format buttons, working or waiting. */
function Marks({ target }: { target: Target | null }) {
  return (
    <>
      {TEXT_MARKS.map((mark) => (
        <Toggle key={mark} label={MARK_LABELS[mark]} shortcut={MARK_KEYS[mark]} on={!!target?.marks[mark]} disabled={!target} onClick={() => target?.toggle(mark)}>
          {MARK_FACES[mark]}
        </Toggle>
      ))}
    </>
  );
}

/** What goes with a line of page text: what to do if it grows too wide, what a save would say, and the way back. */
function PageTextActions({ edit }: { edit: EditController }) {
  const sel = edit.selected;
  const run = sel?.kind === "run" ? edit.run(sel.page, sel.id) : undefined;
  if (!sel || !run) return null;
  const pending = edit.textEdit(sel.page, run.id);
  const editing = edit.editing?.run.id === run.id ? edit.editing : null;
  const looks = edit.looks(run, editing ? editing.style : styleOfEdit(pending));
  const warnings = editing ? edit.editingWarnings : (edit.pending().find((p) => p.id === pending?.id)?.warnings ?? []);
  const count = `${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}`;
  return (
    <div className="pli-group" data-group="page-text">
      <button type="button" className="pli-tool pli-pdf-tool pli-pdf-bartext" aria-label="Shrink to fit if too wide" title="If the new text is wider than the old, narrow it to fit" aria-pressed={looks.fit === "shrink"} onMouseDown={keepFocus} onClick={() => void edit.setStyle({ fit: looks.fit === "shrink" ? "none" : "shrink" })}>
        Shrink to fit
      </button>
      {warnings.length > 0 && (
        <Dropdown
          label={`${count} about this text`}
          panel={() => (
            <ul className="pli-edit-warnings" role="note" aria-label="Warnings">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        >
          <span className="pli-pdf-barwarn" data-warnings={warnings.length}>
            {count}
          </span>
        </Dropdown>
      )}
      {pending && !editing && (
        <button type="button" className="pli-tool pli-pdf-tool pli-pdf-bartext" aria-label="Keep original" title="Take this change back" onMouseDown={keepFocus} onClick={() => edit.remove(pending.id)}>
          Keep original
        </button>
      )}
    </div>
  );
}

/** What goes with a picture of the page. */
function PictureActions({ edit, page, id }: { edit: EditController; page: string; id: string }) {
  const change = edit.imageEdit(page, id);
  const picker = useContext(FilePickerContext);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pli-group" data-group="picture">
      <ReplacePicture c={edit} picker={picker} input={input} className="pli-tool pli-pdf-tool pli-pdf-bartext" />
      <button type="button" className="pli-tool pli-pdf-tool pli-pdf-bartext" aria-label="Delete picture" disabled={change?.picture === null} onMouseDown={keepFocus} onClick={() => void edit.deletePicture()}>
        Delete picture
      </button>
      <select className="pli-select" aria-label="How a new picture fits" title="How a new picture fits" value={change?.fit ?? edit.fit} onChange={(e) => void edit.setFit(e.target.value as "contain" | "stretch")}>
        <option value="contain">Keep proportions</option>
        <option value="stretch">Stretch to fill</option>
      </select>
      {change && (
        <button type="button" className="pli-tool pli-pdf-tool pli-pdf-bartext" aria-label="Keep original" title="Take this change back" onMouseDown={keepFocus} onClick={() => edit.remove(change.id)}>
          Keep original
        </button>
      )}
    </div>
  );
}

function Bar({ annot, edit }: { annot: AnnotController | null; edit: EditController | null }) {
  useSyncExternalStore(annot?.subscribe ?? never, annot?.getVersion ?? zero, annot?.getVersion ?? zero);
  useSyncExternalStore(edit?.subscribe ?? never, edit?.getSnapshot ?? zero, edit?.getSnapshot ?? zero);
  useSessionRevision((annot ?? edit)!.session);
  const t = formatTarget(annot, edit);
  const boxes = !!annot && !annot.readOnly && annot.tools.has("text");
  const pages = !!edit && !edit.readOnly;
  // Without the Text box tool and the Edit tool there is a bar only for a text box that is picked (one the file came with).
  if (!boxes && !pages && !t) return null;
  const picked = !t && pages && edit!.active ? edit!.selected : null;
  const picture = picked?.kind === "image" ? picked : null;
  const locked = picked?.kind === "run" ? edit!.run(picked.page, picked.id) : undefined;
  const box = t?.kind === "box";
  const fonts = t?.kind === "edit" ? edit!.options.fonts : annot?.options.fonts;
  const lineLabel = (w: number) => (w === 0 ? "No border" : `${w} pt`);
  return (
    <ToolBar className="pli-pdf-formatbar" aria-label="Text formatting" data-target={t?.kind ?? (picture ? "picture" : "none")}>
      {t && (
        <div className="pli-group" data-group="font">
          {fonts === false ? (
            <select className="pli-select" aria-label="Font" title="Font" value={STANDARD_FAMILIES.includes(t.family) ? t.family : ""} onChange={(e) => t.setText({ family: e.target.value })}>
              {!STANDARD_FAMILIES.includes(t.family) && <option value="">{t.family}</option>}
              {STANDARD_FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          ) : (
            <FontPicker fonts={fonts} value={t.family} mixed={t.mixedFont} onChange={(family) => family && t.setText({ family })} label="Font" />
          )}
          <SizeBox value={t.size} onApply={(size) => t.setText({ size })} />
        </div>
      )}
      {picture ? (
        <PictureActions edit={edit!} page={picture.page} id={picture.id} />
      ) : (
        <div className="pli-group" data-group="marks">
          <Marks target={t} />
          {t && <ColorPicker label="Text colour" value={t.color} icon={Icons.textColor} noneLabel="Black" onChange={(color) => t.setText({ color: color ?? "#000000" })} />}
          {box && t.setFill && <ColorPicker label="Fill colour" value={t.fill} icon={Icons.fill} noneLabel="No fill" onChange={(color) => t.setFill!(color ?? undefined)} />}
        </div>
      )}
      {box && (
        <div className="pli-group" data-group="align">
          {(["left", "center", "right"] as const).map((al) => (
            <Toggle key={al} label={`Align ${al}`} on={t.align === al} onClick={() => t.setText({ align: al })}>
              {Icons[al]}
            </Toggle>
          ))}
        </div>
      )}
      {box && t.setWidth && (
        <div className="pli-group" data-group="border">
          <Dropdown label="Border width" panel={(close) => <MenuList label="Border width" close={close} items={WIDTHS.map((w) => ({ label: lineLabel(w), checked: (t.width ?? 0) === w, onSelect: () => t.setWidth!(w) }))} />}>
            {I.borderWidth}
          </Dropdown>
        </div>
      )}
      {t?.kind === "edit" && <PageTextActions edit={edit!} />}
      {!t && !picture && <span className="pli-pdf-barhint">{locked && !locked.editable ? (locked.reason ?? "This text cannot be edited.") : "Select text to format it"}</span>}
    </ToolBar>
  );
}

const never = () => () => {};
const zero = () => 0;
