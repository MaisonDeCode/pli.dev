---
"@pli.dev/sheets": minor
"@pli.dev/sheets-react": minor
---

Ctrl or Cmd+click on a cell, row or column that is already selected now takes it out of the selection, as in Excel and Google Sheets. Before, a second Ctrl+click did nothing, so a cell picked by mistake could only be dropped by starting the selection again. A cell clicked out of a larger range splits the range around it, a row or column clicked out of a run of rows or columns leaves the rest, and the active cell moves to a cell that is still selected. The last cell, row or column selected stays, so the grid always has an active cell. Dragging with Ctrl or Cmd from a selected cell, or across selected row or column headings, takes out the whole block that was dragged across. Taking something out is not an undo step. The grid says what was removed to screen readers. The engine has `removeFromSelection`, `selectionCovers` and `subtractBounds` for this.
