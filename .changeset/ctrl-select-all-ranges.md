---
"@pli.dev/sheets-react": minor
---

Rows, columns and cells picked with Ctrl or Cmd now all take part when you change them. Before, formatting and Delete already covered every range, but Hide, Delete and Insert for rows and columns used only the last range picked, so selecting rows 1, 3 and 5 and choosing Hide row hid just row 5. Those commands now work on every selected row or column (one undo step, with the later ones done first so the row numbers still line up), the menus count them all ("Delete 3 rows"), dragging the edge of one selected column or row sizes every selected column or row, and double-clicking a column edge fits every selected column to its own contents.
