import { useEffect, useState } from "react";
import { Icons, keepFocus } from "@pli.dev/react";

/** Sizes the plus and minus buttons step through, in points. */
export const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
/** What a cell with no size of its own is drawn at (13 pixels). */
export const DEFAULT_SIZE = 10;

/** The next size up or down the list from `size`. */
export function stepSize(size: number, direction: 1 | -1): number | undefined {
  return direction > 0 ? SIZES.find((s) => s > size) : [...SIZES].reverse().find((s) => s < size);
}

export interface FontSizeBoxProps {
  /** The size of the active cell, in points; undefined when it has none of its own. */
  value: number | undefined;
  disabled: boolean;
  onChange(size: number): void;
}

/** The font size of the selected cells: a box to type a size in, and buttons that step through the usual sizes. */
export function FontSizeBox({ value, disabled, onChange }: FontSizeBoxProps) {
  const size = value ?? DEFAULT_SIZE;
  const [text, setText] = useState(String(size));
  useEffect(() => setText(String(size)), [size]);
  const apply = (n: number) => {
    if (Number.isFinite(n) && n >= 1 && n <= 400) onChange(Math.round(n * 2) / 2);
    else setText(String(size));
  };
  const step = (d: 1 | -1) => {
    const next = stepSize(size, d);
    if (next) apply(next);
  };
  return (
    <div className="pli-size" role="group" aria-label="Font size">
      <button type="button" className="pli-tool" aria-label="Decrease font size" disabled={disabled} onMouseDown={keepFocus} onClick={() => step(-1)}>{Icons.minus}</button>
      <input
        className="pli-size-input"
        aria-label="Font size"
        inputMode="decimal"
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== "" && Number(text) !== size && apply(Number(text))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply(Number(text));
          }
        }}
      />
      <button type="button" className="pli-tool" aria-label="Increase font size" disabled={disabled} onMouseDown={keepFocus} onClick={() => step(1)}>{Icons.plus}</button>
    </div>
  );
}
