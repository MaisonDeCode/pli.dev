---
"@pli.dev/sheets": minor
"@pli.dev/sheets-react": minor
---

Pick or type a date, time or number format for the selected cells. The number format button and **Format > Number** now end with **More formats…**, a dialog with a box for a format code and a list of ready-made dates (`yyyy-mm-dd`, `mm/dd/yyyy`, `dd/mm/yyyy`, `d mmm yyyy`, `mmmm d, yyyy`, …), times and dates with times, each shown with the value of the active cell as you choose. The button now names the active cell's format, or shows its code when it isn't in the list, instead of "Custom". The engine gets `formatProblem(code)`, which says why a format code can't be used (an unclosed quote, or a bare letter such as the `T` in `yyyy-mm-ddThh:mm`), and `isDateFormat` is exported.

A date typed or pasted into a cell that has a date or time format is now read as a date and shown in that cell's format (typing `12/1/2026` into a `YYYY-MM-DD` cell gives `2026-12-01`), where before the cell took the format the date was typed in. A cell formatted as Text (`@`) now keeps what is typed as text. `cellFromInput(text, fmt?)` takes the cell's current format for this. `formatProblem` also refuses `General` mixed with other codes.
