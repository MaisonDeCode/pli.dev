---
"@pli.dev/sheets": minor
"@pli.dev/sheets-react": minor
---

Hidden rows and columns are now left alone, whether they were hidden by hand, by a group or by a filter. The status bar's sum, average and count skip them. Pasting writes into the next rows and columns that show instead of the hidden ones, and copy, cut, fill, and the fill handle take and write only the cells that show. Fonts, colours, borders, number formats and Delete change only what shows. Tab, Enter, the arrow keys, Home, End, Ctrl+arrow, Page Up and Page Down step over hidden rows and columns, and Find, Replace and spelling skip hidden cells. The lists in a filter count only the rows that show, and sorting leaves hidden rows where they are. `AGGREGATE` now ignores hidden rows with options 1, 3, 5 and 7, and cells that hold a `SUBTOTAL` or `AGGREGATE` with options 0 to 3.
 The cell menu and Edit menu gain Hide and Unhide for rows and columns, and the session gains `setRowsHidden` and `setColumnsHidden`.

The engine exports `visibleBounds`, `visibleList`, `landing`, `nearestVisible`, `cellHidden` and the rest of the helpers in `visible.ts`, `selectionStatistics` for a status bar of your own, and optional `hiding` arguments on the selection moves in `grid.ts`. `session.copy`, `move`, `toText`, `toHtml`, `pasteText`, `pasteHtml`, `pasteValues`, `fill` and `autofill` skip hidden cells; `session.setStyle`, `clear` and the other cell edits still act on every cell of the range you give them, and the grid passes them the cells that show.
