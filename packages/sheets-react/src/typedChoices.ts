import { cellChoices, filterChoices, typedFragment, type ChipOption, type SheetSession } from "@pli.dev/sheets";

/** Where the list under a dropdown cell being typed into gets its choices, and how the cell treats what isn't one of them. */
export interface ChoiceSource {
  options: ChipOption[];
  multiple: boolean;
  separator: string | undefined;
  /** The cell refuses text that isn't a choice, so the best match is picked ahead (Enter takes it). */
  strict: boolean;
  /** What the cell holds now, as the choices it has. */
  selected: string[];
}

/** The list of the cell, if it has one that typing can narrow: a dropdown, or a list under data validation (unless its arrow is hidden). */
export function choiceSourceOf(session: SheetSession, sheetId: string, address: string): ChoiceSource | null {
  const cell = session.cell(sheetId, address);
  const control = cell?.control;
  if (control) {
    if (control.type !== "dropdown") return null;
    return { options: control.options, multiple: !!control.multiple, separator: control.separator, strict: !!control.strict, selected: cellChoices(cell) };
  }
  const rule = session.validationAt(sheetId, address);
  if (rule?.kind !== "list" || rule.hideArrow) return null;
  const options = session.validationChoices(sheetId, address).map((value) => ({ value }));
  if (options.length === 0) return null;
  return { options, multiple: !!rule.multiple, separator: rule.separator, strict: (rule.alert ?? "stop") === "stop", selected: session.validationSelection(sheetId, address) };
}

/** The choices that match the text typed in the cell, those that start with it first. */
export function matchingChoices(source: ChoiceSource, text: string): ChipOption[] {
  return filterChoices(source.options, typedFragment(text, source.multiple, source.separator), (o) => (o.label !== undefined && o.label !== o.value ? [o.label, o.value] : o.value));
}

/** Which match is highlighted when the list first shows or its matches change: the best one where the cell would refuse anything else, or one that is exactly what was typed; otherwise none (Enter then keeps the text). */
export function startingMatch(matches: readonly ChipOption[], source: ChoiceSource, text: string): number {
  if (matches.length === 0) return -1;
  const typed = typedFragment(text, source.multiple, source.separator).trim().toLowerCase();
  const exact = matches.findIndex((o) => o.value.toLowerCase() === typed || o.label?.toLowerCase() === typed);
  if (exact >= 0) return exact;
  return source.strict && typed !== "" ? 0 : -1;
}

/** The highlighted match after an arrow key (round the ends; from none, down goes to the first and up to the last). */
export function stepMatch(active: number, count: number, key: "ArrowDown" | "ArrowUp"): number {
  if (count === 0) return -1;
  if (active < 0) return key === "ArrowDown" ? 0 : count - 1;
  return (active + (key === "ArrowDown" ? 1 : count - 1)) % count;
}
