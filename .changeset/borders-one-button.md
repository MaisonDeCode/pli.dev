---
"@pli.dev/react": minor
"@pli.dev/sheets-react": minor
---

Sheets has one Borders button instead of two. The separate Border color button is gone: **Line color** is now inside the Borders menu (and **Format > Borders**) and opens the whole palette, the same swatches, no-colour button and custom colour as the other colour buttons. The colour you pick is still given to the lines already on the selected cells, and cells with no lines yet get All borders in that colour, so picking a colour always does something, and the Borders button shows the current line colour as a bar under its icon (a rainbow bar when the selected lines differ). A menu item can now open a panel of your own as its submenu: give a `MenuItem` a `panel` function instead of `items`. `ColorPanel` (the palette on its own) is exported from `@pli.dev/react`.
