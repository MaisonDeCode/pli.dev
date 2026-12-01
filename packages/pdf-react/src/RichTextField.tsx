/**
 * The field text is written in when parts of it can look different: a `contenteditable` element whose text is drawn from a
 * `RichText` (one `<span>` per stretch that looks the same). The browser does the typing, the caret, spelling and input
 * methods; this component reads the result back as a plain string, and the caller says what each character looks like.
 * Paste and drop bring in plain text only, the browser's own formatting is turned away, and undo and redo are kept here
 * (the browser's history does not survive a redraw).
 */
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { textSegments, type RichText, type TextSegment } from "@pli.dev/pdf";
import { INPUT_FORMATS, formatKey, markCss, type FormatCommand, type TextSelection } from "./richEdit";

export interface RichTextFieldProps {
  /** What is being edited. A new key starts a new undo history and puts the caret at the end. */
  editKey: string;
  value: RichText;
  /** Where the caret or the selection belongs when the text is redrawn. Left out: the end. */
  selection?: TextSelection;
  multiline?: boolean;
  label: string;
  className?: string;
  style?: CSSProperties;
  spellCheck?: boolean;
  /** Extra `data-` attributes. */
  data?: Record<`data-${string}`, string>;
  /** The string after the person changed it, and where the caret is. */
  onInput: (text: string, caret: number) => void;
  onSelect: (selection: TextSelection) => void;
  onFormat: (command: FormatCommand) => void;
  /** Undo or redo inside the field: put this text back. */
  onRestore: (value: RichText, selection: TextSelection) => void;
  /** The text was drawn or changed (the element has its new size). */
  onDrawn?: (element: HTMLDivElement) => void;
  onBlur: () => void;
  /** Every key that is not a format: Escape, Enter, ... */
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
}

const TAIL = "data-tail";
/** Typing that follows within this many milliseconds is one step of undo. */
const BURST_MS = 800;

const markKey = (m: Pick<TextSegment, "bold" | "italic" | "underline" | "strike">): string => `${m.bold ? "b" : ""}${m.italic ? "i" : ""}${m.underline ? "u" : ""}${m.strike ? "s" : ""}`;

let plaintextOnly: boolean | undefined;
/** `plaintext-only` keeps the browser from adding markup of its own; older browsers do not have it. */
function editableMode(): "plaintext-only" | true {
  if (plaintextOnly === undefined) {
    try {
      const probe = document.createElement("div");
      probe.contentEditable = "plaintext-only";
      plaintextOnly = probe.contentEditable === "plaintext-only";
    } catch {
      plaintextOnly = false;
    }
  }
  return plaintextOnly ? "plaintext-only" : true;
}

/** The pieces of a field in reading order: its text nodes, and the line breaks the browser may have put in as elements. */
function walk(root: Node, visit: (node: Node, text: string) => boolean | void): boolean {
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 3) {
      if (visit(child, child.nodeValue ?? "") === false) return false;
    } else if (child.nodeName === "BR") {
      if (visit(child, (child as Element).hasAttribute(TAIL) ? "" : "\n") === false) return false;
    } else {
      // A block the browser made for a new line starts one.
      if (/^(DIV|P)$/.test(child.nodeName) && child.previousSibling && visit(child, "\n") === false) return false;
      if (!walk(child, visit)) return false;
    }
  }
  return true;
}

export function readField(root: Node): string {
  let out = "";
  walk(root, (_node, text) => void (out += text));
  return out;
}

/** How many characters come before a position the browser gives (a node and an offset in it). */
function offsetIn(root: Node, node: Node, offset: number): number {
  const range = root.ownerDocument!.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return readField(range.cloneContents()).length;
}

/** The selection inside the field as offsets in its text, or null when the selection is elsewhere. */
export function fieldSelection(root: HTMLElement): TextSelection | null {
  const selection = root.ownerDocument.getSelection();
  const { anchorNode, focusNode } = selection ?? {};
  if (!selection || !anchorNode || !focusNode || !root.contains(anchorNode) || !root.contains(focusNode)) return null;
  const a = offsetIn(root, anchorNode, selection.anchorOffset);
  const b = offsetIn(root, focusNode, selection.focusOffset);
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

/** Selects the characters from `start` to `end` of the field. */
export function selectInField(root: HTMLElement, start: number, end = start): void {
  const place = (at: number): [Node, number] => {
    let left = at;
    let found: [Node, number] | null = null;
    let last: [Node, number] | null = null;
    walk(root, (node, text) => {
      if (node.nodeType !== 3) {
        left -= text.length;
        return;
      }
      last = [node, text.length];
      if (left <= text.length) {
        found = [node, Math.max(0, left)];
        return false;
      }
      left -= text.length;
    });
    return found ?? last ?? [root, 0];
  };
  const selection = root.ownerDocument.getSelection();
  if (!selection) return;
  const range = root.ownerDocument.createRange();
  range.setStart(...place(start));
  range.setEnd(...place(end));
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Whether the field already shows this text with these looks, so the caret need not be disturbed. */
function shows(root: HTMLElement, value: RichText): boolean {
  const have: [string, string][] = [];
  let tail = false;
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeName === "BR" && (child as Element).hasAttribute(TAIL)) {
      tail = true;
      continue;
    }
    if (child.nodeType !== 1 || child.nodeName !== "SPAN") {
      if (child.nodeType === 3 && !child.nodeValue) continue;
      return false;
    }
    const span = child as HTMLElement;
    if (span.children.length > 0 || span.dataset.m === undefined) return false;
    const text = span.textContent ?? "";
    if (!text) continue;
    const last = have[have.length - 1];
    if (last && last[1] === span.dataset.m) last[0] += text;
    else have.push([text, span.dataset.m]);
  }
  const want = textSegments(value.text, value.base, value.spans);
  return tail === value.text.endsWith("\n") && want.length === have.length && want.every((s, i) => s.text === have[i]![0] && markKey(s) === have[i]![1]);
}

function draw(root: HTMLElement, value: RichText): void {
  const doc = root.ownerDocument;
  const nodes: Node[] = textSegments(value.text, value.base, value.spans).map((segment) => {
    const span = doc.createElement("span");
    span.dataset.m = markKey(segment);
    Object.assign(span.style, markCss(segment));
    span.textContent = segment.text;
    return span;
  });
  // Without something after it, the empty line a final line break makes has no height and no place for the caret.
  if (value.text.endsWith("\n")) {
    const br = doc.createElement("br");
    br.setAttribute(TAIL, "");
    nodes.push(br);
  }
  root.replaceChildren(...nodes);
}

interface Snapshot {
  value: RichText;
  selection: TextSelection;
}

const signature = (v: RichText): string => JSON.stringify([v.text, v.base, v.spans]);

export function RichTextField(p: RichTextFieldProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(p);
  latest.current = p;
  const composing = useRef(false);
  const history = useRef<{ key: string; undo: Snapshot[]; redo: Snapshot[]; now: Snapshot; typedAt: number; typing: boolean; restoring: boolean } | null>(null);
  const caretAtEnd = (): TextSelection => ({ start: latest.current.value.text.length, end: latest.current.value.text.length });
  const wanted = (): TextSelection => latest.current.selection ?? caretAtEnd();

  // Draw what the value says, whenever the field does not already show it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || composing.current) return;
    if (!shows(el, p.value)) {
      const focused = el.ownerDocument.activeElement === el;
      draw(el, p.value);
      if (focused) selectInField(el, wanted().start, wanted().end);
    }
    p.onDrawn?.(el);
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const at = caretAtEnd();
    selectInField(el, at.start);
    latest.current.onSelect(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.editKey]);

  // Remember what the text was, to take a change back.
  const now = signature(p.value);
  useEffect(() => {
    const snapshot: Snapshot = { value: latest.current.value, selection: wanted() };
    const h = history.current;
    if (!h || h.key !== p.editKey) {
      history.current = { key: p.editKey, undo: [], redo: [], now: snapshot, typedAt: 0, typing: false, restoring: false };
      return;
    }
    if (signature(h.now.value) === now) return;
    if (h.restoring) h.restoring = false;
    else {
      const time = Date.now();
      if (!(h.typing && time - h.typedAt < BURST_MS)) h.undo.push(h.now);
      if (h.undo.length > 200) h.undo.shift();
      h.redo = [];
      h.typedAt = h.typing ? time : 0;
    }
    h.typing = false;
    h.now = snapshot;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, p.editKey]);

  const step = (from: "undo" | "redo") => {
    const h = history.current;
    const target = h?.[from].pop();
    if (!h || !target) return;
    h[from === "undo" ? "redo" : "undo"].push({ value: latest.current.value, selection: wanted() });
    h.restoring = true;
    h.typedAt = 0;
    latest.current.onRestore(target.value, target.selection);
  };

  const changed = (typed: boolean) => {
    const el = ref.current;
    if (!el) return;
    const text = readField(el);
    const caret = fieldSelection(el)?.end ?? text.length;
    if (history.current) history.current.typing = typed && Math.abs(text.length - latest.current.value.text.length) <= 1;
    latest.current.onInput(text, caret);
  };

  /** Puts plain text where the selection is. */
  const insert = (raw: string) => {
    const el = ref.current;
    if (!el) return;
    const text = latest.current.multiline ? raw.replace(/\r\n?/g, "\n") : raw.replace(/[\r\n]+/g, " ");
    const { value } = latest.current;
    const at = fieldSelection(el) ?? wanted();
    latest.current.onInput(value.text.slice(0, at.start) + text + value.text.slice(at.end), at.start + text.length);
  };

  const run = useRef({ step, insert });
  run.current = { step, insert };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const doc = el.ownerDocument;
    const selected = () => {
      if (composing.current) return;
      const at = fieldSelection(el);
      if (at) latest.current.onSelect(at);
    };
    const before = (e: InputEvent) => {
      const mark = INPUT_FORMATS[e.inputType];
      if (mark) latest.current.onFormat({ type: "mark", mark });
      else if (e.inputType === "historyUndo") run.current.step("undo");
      else if (e.inputType === "historyRedo") run.current.step("redo");
      else if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
        if (latest.current.multiline) run.current.insert("\n");
      } else if (!e.inputType.startsWith("format")) return;
      e.preventDefault();
    };
    doc.addEventListener("selectionchange", selected);
    el.addEventListener("beforeinput", before);
    return () => {
      doc.removeEventListener("selectionchange", selected);
      el.removeEventListener("beforeinput", before);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={p.className}
      role="textbox"
      aria-label={p.label}
      aria-multiline={!!p.multiline}
      contentEditable={editableMode()}
      suppressContentEditableWarning
      tabIndex={0}
      spellCheck={p.spellCheck}
      {...p.data}
      style={p.style}
      onInput={() => !composing.current && changed(true)}
      onCompositionStart={() => (composing.current = true)}
      onCompositionEnd={() => {
        composing.current = false;
        changed(true);
      }}
      onPaste={(e) => {
        e.preventDefault();
        e.stopPropagation();
        insert(e.clipboardData?.getData("text/plain") ?? "");
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = e.dataTransfer?.getData("text/plain");
        if (text) insert(text);
      }}
      onBlur={() => latest.current.onBlur()}
      onKeyDown={(e) => {
        // Keys typed here are text, not shortcuts of the editor around it.
        e.stopPropagation();
        const command = e.nativeEvent.isComposing ? null : formatKey(e);
        if (!command) return latest.current.onKeyDown(e);
        // Also where the format is not one this text has: Ctrl+U is not to show the page's source, nor Ctrl+Shift+R to reload.
        e.preventDefault();
        if (command.type === "undo" || command.type === "redo") return step(command.type);
        const el = ref.current;
        // The selection as it is this moment: the browser reports changes of it a little later.
        const at = el && fieldSelection(el);
        if (at) latest.current.onSelect(at);
        latest.current.onFormat(command);
      }}
    />
  );
}
