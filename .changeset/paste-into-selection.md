---
"@pli.dev/sheets-react": minor
---

Pasting into a selection bigger than the copy now fills the selection. Before, only the first cell got anything: copying one cell and pasting it over six selected cells filled one, and four copied cells pasted over six filled four. Now one cell goes into every selected cell, and a copy that does not divide the selection evenly repeats from its start, so four cells over six give all six (the last two are the first two again). Every range picked with Ctrl or Cmd gets the paste, and the whole thing is one undo step with the selection kept. It works for copies made in the grid, for Paste special values, and for text or a table copied from another program (whole copies only). Cut and a transposed paste still land once.
