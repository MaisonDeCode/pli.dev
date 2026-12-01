/**
 * What the two text editors of the PDF editor share (the text box, and the retyping of page text): which key asks for which
 * format, and how a format applies to a selection or to what is typed next. No DOM and no React: see `RichTextField`.
 */
import type { CSSProperties } from "react";
import { TEXT_MARKS, hasMark, setMark, typingMarks, type RichText, type TextMark, type TextMarks } from "@pli.dev/pdf";
import { MOD, registerShortcuts, type Shortcut } from "./shortcuts";

export interface TextSelection {
  start: number;
  end: number;
}

export type FormatCommand =
  | { type: "mark"; mark: TextMark }
  | { type: "clear" }
  | { type: "size"; dir: 1 | -1 }
  | { type: "align"; align: "left" | "center" | "right" };

export type EditorKey = FormatCommand | { type: "undo" } | { type: "redo" };

/** Save, Save a copy or Print asked for while text is being written (the viewer's keys, which the field would keep to itself). */
export function fileKey(e: FormatKeyEvent): "save" | "save-copy" | "print" | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const letter = /^Key[A-Z]$/.test(e.code ?? "") && !/^[a-z]$/i.test(e.key) ? e.code!.slice(3).toLowerCase() : e.key.toLowerCase();
  if (letter === "s") return e.shiftKey ? "save-copy" : "save";
  return letter === "p" && !e.shiftKey ? "print" : null;
}

/** The sizes the size buttons and their keys step through, in points. */
export const FONT_SIZES = [6, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72, 96, 144, 200];

export const nextSize = (size: number, dir: 1 | -1): number | undefined => (dir > 0 ? FONT_SIZES.find((s) => s > size + 0.01) : [...FONT_SIZES].reverse().find((s) => s < size - 0.01));

export const MARK_LABELS: Record<TextMark, string> = { bold: "Bold", italic: "Italic", underline: "Underline", strike: "Strikethrough" };

/** How each format's keys are written for this platform. */
export const MARK_KEYS: Record<TextMark, string> = { bold: `${MOD}B`, italic: `${MOD}I`, underline: `${MOD}U`, strike: `${MOD}Shift+X` };

export const CLEAR_KEYS = `${MOD}\\`;

export interface FormatKeyEvent {
  key: string;
  /** The physical key, for layouts whose letters are not Latin and for keys Shift changes. */
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** The format (or undo, redo) a key press asks for while text is being written, or null. The same keys as Pli Docs. */
export function formatKey(e: FormatKeyEvent): EditorKey | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const code = e.code ?? "";
  const letter = /^Key[A-Z]$/.test(code) && !/^[a-z]$/i.test(e.key) ? code.slice(3).toLowerCase() : e.key.toLowerCase();
  if (e.shiftKey) {
    if (letter === "x") return { type: "mark", mark: "strike" };
    if (letter === "l") return { type: "align", align: "left" };
    if (letter === "e") return { type: "align", align: "center" };
    if (letter === "r") return { type: "align", align: "right" };
    if (letter === "z") return { type: "redo" };
    if (e.key === ">" || e.key === "." || code === "Period") return { type: "size", dir: 1 };
    if (e.key === "<" || e.key === "," || code === "Comma") return { type: "size", dir: -1 };
    return null;
  }
  if (letter === "b") return { type: "mark", mark: "bold" };
  if (letter === "i") return { type: "mark", mark: "italic" };
  if (letter === "u") return { type: "mark", mark: "underline" };
  if (e.key === "\\" || code === "Backslash") return { type: "clear" };
  if (letter === "z") return { type: "undo" };
  if (letter === "y") return { type: "redo" };
  return null;
}

/** The formats a browser asks for itself (a menu of the system, a touch bar, a phone's selection menu). */
export const INPUT_FORMATS: Record<string, TextMark> = { formatBold: "bold", formatItalic: "italic", formatUnderline: "underline", formatStrikeThrough: "strike" };

/** Whether the format shows as on: for a selection, all of it has it; at a caret, what is typed next would. */
export function markIsOn(value: RichText, selection: TextSelection, typing: TextMarks | undefined, mark: TextMark): boolean {
  if (selection.end > selection.start) return hasMark(value, mark, selection.start, selection.end);
  return typing?.[mark] ?? typingMarks(value, selection.start)[mark];
}

export interface Formatted {
  value: RichText;
  /** The formats chosen for what is typed next; undefined when the text itself changed. */
  typing?: TextMarks;
}

/** Puts the given formats on the selection, or (at a caret) on what is typed next. */
export function applyMarks(value: RichText, selection: TextSelection, typing: TextMarks | undefined, marks: TextMarks): Formatted {
  if (selection.end <= selection.start) return { value, typing: { ...typing, ...marks } };
  let next = value;
  for (const mark of TEXT_MARKS) if (marks[mark] !== undefined) next = setMark(next, mark, marks[mark]!, selection.start, selection.end);
  return { value: next };
}

/** The CSS of a stretch of text. Every property is given, so a stretch can also be plainer than the box around it. */
export const markCss = (m: Required<TextMarks>): CSSProperties => ({
  fontWeight: m.bold ? 700 : 400,
  fontStyle: m.italic ? "italic" : "normal",
  textDecoration: decoration(m),
});

export const decoration = (m: TextMarks): string => [m.underline ? "underline" : "", m.strike ? "line-through" : ""].filter(Boolean).join(" ") || "none";

/** The keys that format text while it is written, for the keyboard help and the documentation. */
export function textShortcutTable(): Shortcut[] {
  return [
    { keys: MARK_KEYS.bold, action: "Bold: the selected text, or what you type next" },
    { keys: MARK_KEYS.italic, action: "Italic" },
    { keys: MARK_KEYS.underline, action: "Underline" },
    { keys: MARK_KEYS.strike, action: "Strikethrough" },
    { keys: CLEAR_KEYS, action: "Clear bold, italic, underline and strikethrough (page text goes back to the look the line had)" },
    { keys: `${MOD}Shift+. and ${MOD}Shift+,`, action: "Larger, smaller text (the whole text box or line)" },
    { keys: `${MOD}Shift+L, ${MOD}Shift+E, ${MOD}Shift+R`, action: "Align a text box left, centre, right (while typing in it)" },
    { keys: `${MOD}Z, ${MOD}Shift+Z, ${MOD}Y`, action: "While typing: undo, redo" },
    { keys: `${MOD}S, ${MOD}Shift+S, ${MOD}P`, action: "While typing: keep what is typed, then save, save a copy, print" },
  ];
}

registerShortcuts("Text formatting", textShortcutTable);
