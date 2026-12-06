---
"@pli.dev/sheets": minor
"@pli.dev/sheets-react": minor
---

The list of values in a filter menu is now in order, as in Excel. Before, it was sorted by the text each cell shows, so a column of numbers came out 1, 100, 111, 2, 23, 3000000, 4, ordered by their first digit. Numbers (and dates) now run from smallest to largest by their whole value (1, 2, 4, 23, 100, 111, 3000000, including decimals, negatives and formatted numbers such as $1,956.00), then text alphabetically whatever the capitals, then TRUE and FALSE, then errors, and (Blanks) at the bottom. This is the same for a sheet's filter and a table's. The two sorts in the filter menu, the cell and right-click menus, the Sort dialog and the filter view list now say ascending and descending instead of A to Z and Z to A, since the same item sorts numbers and text; numbers sort by value and text alphabetically, as they did.
