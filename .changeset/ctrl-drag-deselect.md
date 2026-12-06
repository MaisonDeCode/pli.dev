---
"@pli.dev/sheets-react": patch
---

Holding Ctrl or Cmd and dragging across cells, rows or columns that are already selected now takes them out of the selection, as Excel does, where before the drag added a range on top. The press has to start on something that is selected; whatever the drag covers of the selection comes out, what is around it stays, and the last cell is never removed. Ctrl or Cmd+click on a single selected cell, row or column still takes just that one out, and on the heading of a row or column that a block of cells runs through it takes that row or column out of the block (with A19:G35 selected, row 19 leaves A20:G35), where before it added the whole row. On a Mac, Ctrl+click is also the right-click and opens the cell menu, so Cmd is the key there.
