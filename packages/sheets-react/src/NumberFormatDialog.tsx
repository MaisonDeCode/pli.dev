import { useEffect, useId, useState } from "react";
import { Dialog } from "@pli.dev/react";
import { formatProblem, formatValue } from "@pli.dev/sheets";
import { FORMAT_GROUPS, SAMPLE_SERIAL, sameFormat } from "./numberformat";

export interface NumberFormatDialogProps {
  open: boolean;
  /** The format of the active cell, `null` for General. */
  current: string | null;
  /** The number in the active cell, to preview with; without one the dialog uses an example date. */
  sample: number | null;
  onClose(): void;
  /** Gets the format to apply (`null` for General). */
  onApply(format: string | null): void;
}

/** "More formats…": pick a date, time or number format from a list, or type a format code, and see it on a real value before applying it. */
export function NumberFormatDialog({ open, current, sample, onClose, onApply }: NumberFormatDialogProps) {
  const [code, setCode] = useState("");
  const id = useId();

  useEffect(() => {
    if (!open) return;
    setCode(current ?? "General");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const value = sample ?? SAMPLE_SERIAL;
  const problem = formatProblem(code);
  const preview = (format: string) => formatValue(value, format).text;

  const apply = () => {
    if (problem) return;
    onApply(/^general$/i.test(code.trim()) ? null : code);
  };

  return (
    <Dialog
      open={open}
      title="More formats"
      onClose={onClose}
      onSubmit={apply}
      actions={
        <>
          <button type="button" className="pli-button" onClick={onClose}>Cancel</button>
          <button type="submit" className="pli-button pli-button-primary">Apply</button>
        </>
      }
    >
      <div className="pli-chartform pli-ruleform pli-fmtform">
        <label>
          Format code
          <input
            type="text"
            autoFocus
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            value={code}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${id}-hint`}
            placeholder="yyyy-mm-dd"
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <p className="pli-ruleform-hint" id={`${id}-hint`}>
          y is the year, m the month, d the day, h the hour and s the second; use mm after an hour for minutes. yyyy shows 2023 and yy shows 23, mmm shows Mar and mmmm shows March. Put text in quotes.
        </p>
        <div className="pli-fmt-preview" aria-live="polite">
          <span>{sample === null ? "Example" : "In this cell"}</span>
          {problem ? <strong className="pli-dropdown-error" role="alert">{problem}</strong> : <strong data-testid="format-preview">{preview(code)}</strong>}
        </div>
        <div className="pli-fmt-list" role="listbox" aria-label="Formats">
          {FORMAT_GROUPS.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <div className="pli-fmt-group">{g.title}</div>
              {g.presets.map((p) => (
                <button
                  key={p.format}
                  type="button"
                  role="option"
                  aria-selected={sameFormat(p.format, code)}
                  className="pli-fmt-option"
                  onClick={() => setCode(p.format)}
                  onDoubleClick={() => onApply(p.format)}
                >
                  <span>{p.label}</span>
                  <span className="pli-fmt-example">{preview(p.format)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
