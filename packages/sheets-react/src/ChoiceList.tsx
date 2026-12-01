import type { CSSProperties } from "react";
import { keepFocus } from "@pli.dev/react";
import type { ChipOption } from "@pli.dev/sheets";
import { Pill } from "./menus";

export interface ChoiceListProps {
  /** Ties the list to the text field that is its combobox. */
  id: string;
  matches: readonly ChipOption[];
  /** The highlighted match, or -1. */
  active: number;
  /** What the cell holds now (ticked in the list). */
  selected: readonly string[];
  style: CSSProperties;
  onPick(option: ChipOption): void;
}

/** The id of a match, for the combobox to say which is highlighted. */
export const matchId = (id: string, index: number) => `${id}-${index}`;

/** The list under a dropdown cell while it is typed into: only the choices that match, or a line saying none do. Focus stays in the cell. */
export function ChoiceList({ id, matches, active, selected, style, onPick }: ChoiceListProps) {
  return (
    <div className="pli-grid-choicelist pli-panel" style={style} onMouseDown={keepFocus}>
      {matches.length > 0 ? (
        <ul className="pli-choice-list" id={id} role="listbox" aria-label="Matching choices">
          {matches.map((o, i) => (
            <li key={o.value} id={matchId(id, i)} role="option" aria-selected={i === active} ref={(el) => { if (el && i === active) el.scrollIntoView?.({ block: "nearest" }); }}>
              <button type="button" tabIndex={-1} className="pli-choice-item" data-active={i === active ? "" : undefined} onMouseDown={keepFocus} onClick={() => onPick(o)}>
                <span className="pli-choice-tick" aria-hidden="true">{selected.includes(o.value) ? "✓" : ""}</span>
                <span className="pli-choice-text">
                  <Pill option={o} />
                  {o.description && <span className="pli-choice-description">{o.description}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pli-choice-empty">No matches</div>
      )}
    </div>
  );
}
