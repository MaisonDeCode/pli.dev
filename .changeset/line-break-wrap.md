---
"@pli.dev/sheets": patch
"@pli.dev/sheets-react": patch
---

A line break typed in a cell with Alt+Enter (Option+Enter on a Mac) now stays visible after you leave the cell. The break was always kept in the text, but the cell showed it as one line because Wrap text was off. Finishing a cell that holds a line break now turns Wrap text on for it, as Excel does, and the row grows to show both lines. A cell that was set to not wrap, a formula, and text without a line break are left alone, and the wrapping is part of the same undo step as the text. `session.setCell` and `setCells` take a `wrapBreaks` option for this; it is off unless you ask, so loading data does not change any styles.
