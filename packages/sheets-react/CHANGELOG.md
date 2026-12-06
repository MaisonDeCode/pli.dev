# @pli.dev/sheets-react

## 1.5.0

### Minor Changes

- 8d650f0: Sheets has one Borders button instead of two. The separate Border color button is gone: **Line color** is now inside the Borders menu (and **Format > Borders**) and opens the whole palette, the same swatches, no-colour button and custom colour as the other colour buttons. The colour you pick is still given to the lines already on the selected cells, and cells with no lines yet get All borders in that colour, so picking a colour always does something, and the Borders button shows the current line colour as a bar under its icon (a rainbow bar when the selected lines differ). A menu item can now open a panel of your own as its submenu: give a `MenuItem` a `panel` function instead of `items`. `ColorPanel` (the palette on its own) is exported from `@pli.dev/react`.
- 4b60abb: Ctrl or Cmd+click on a cell, row or column that is already selected now takes it out of the selection, as in Excel and Google Sheets. Before, a second Ctrl+click did nothing, so a cell picked by mistake could only be dropped by starting the selection again. A cell clicked out of a larger range splits the range around it, a row or column clicked out of a run of rows or columns leaves the rest, and the active cell moves to a cell that is still selected. The last cell, row or column selected stays, so the grid always has an active cell. Dragging with Ctrl or Cmd from a selected cell, or across selected row or column headings, takes out the whole block that was dragged across. Taking something out is not an undo step. The grid says what was removed to screen readers. The engine has `removeFromSelection`, `selectionCovers` and `subtractBounds` for this.
- 7cc1e65: Rows, columns and cells picked with Ctrl or Cmd now all take part when you change them. Before, formatting and Delete already covered every range, but Hide, Delete and Insert for rows and columns used only the last range picked, so selecting rows 1, 3 and 5 and choosing Hide row hid just row 5. Those commands now work on every selected row or column (one undo step, with the later ones done first so the row numbers still line up), the menus count them all ("Delete 3 rows"), dragging the edge of one selected column or row sizes every selected column or row, and double-clicking a column edge fits every selected column to its own contents.
- 4b60abb: Pick or type a date, time or number format for the selected cells. The number format button and **Format > Number** now end with **More formats…**, a dialog with a box for a format code and a list of ready-made dates (`yyyy-mm-dd`, `mm/dd/yyyy`, `dd/mm/yyyy`, `d mmm yyyy`, `mmmm d, yyyy`, …), times and dates with times, each shown with the value of the active cell as you choose. The button now names the active cell's format, or shows its code when it isn't in the list, instead of "Custom". The engine gets `formatProblem(code)`, which says why a format code can't be used (an unclosed quote, or a bare letter such as the `T` in `yyyy-mm-ddThh:mm`), and `isDateFormat` is exported.
  
  A date typed or pasted into a cell that has a date or time format is now read as a date and shown in that cell's format (typing `12/1/2026` into a `YYYY-MM-DD` cell gives `2026-12-01`), where before the cell took the format the date was typed in. A cell formatted as Text (`@`) now keeps what is typed as text. `cellFromInput(text, fmt?)` takes the cell's current format for this. `formatProblem` also refuses `General` mixed with other codes.
- 1dc6bf4: The list of values in a filter menu is now in order, as in Excel. Before, it was sorted by the text each cell shows, so a column of numbers came out 1, 100, 111, 2, 23, 3000000, 4, ordered by their first digit. Numbers (and dates) now run from smallest to largest by their whole value (1, 2, 4, 23, 100, 111, 3000000, including decimals, negatives and formatted numbers such as $1,956.00), then text alphabetically whatever the capitals, then TRUE and FALSE, then errors, and (Blanks) at the bottom. This is the same for a sheet's filter and a table's. The two sorts in the filter menu, the cell and right-click menus, the Sort dialog and the filter view list now say ascending and descending instead of A to Z and Z to A, since the same item sorts numbers and text; numbers sort by value and text alphabetically, as they did.
- 4b60abb: Hidden rows and columns are now left alone, whether they were hidden by hand, by a group or by a filter. The status bar's sum, average and count skip them. Pasting writes into the next rows and columns that show instead of the hidden ones, and copy, cut, fill, and the fill handle take and write only the cells that show. Fonts, colours, borders, number formats and Delete change only what shows. Tab, Enter, the arrow keys, Home, End, Ctrl+arrow, Page Up and Page Down step over hidden rows and columns, and Find, Replace and spelling skip hidden cells. The lists in a filter count only the rows that show, and sorting leaves hidden rows where they are. `AGGREGATE` now ignores hidden rows with options 1, 3, 5 and 7, and cells that hold a `SUBTOTAL` or `AGGREGATE` with options 0 to 3.
   The cell menu and Edit menu gain Hide and Unhide for rows and columns, and the session gains `setRowsHidden` and `setColumnsHidden`.
  
  The engine exports `visibleBounds`, `visibleList`, `landing`, `nearestVisible`, `cellHidden` and the rest of the helpers in `visible.ts`, `selectionStatistics` for a status bar of your own, and optional `hiding` arguments on the selection moves in `grid.ts`. `session.copy`, `move`, `toText`, `toHtml`, `pasteText`, `pasteHtml`, `pasteValues`, `fill` and `autofill` skip hidden cells; `session.setStyle`, `clear` and the other cell edits still act on every cell of the range you give them, and the grid passes them the cells that show.
- ffec0c5: Pasting into a selection bigger than the copy now fills the selection. Before, only the first cell got anything: copying one cell and pasting it over six selected cells filled one, and four copied cells pasted over six filled four. Now one cell goes into every selected cell, and a copy that does not divide the selection evenly repeats from its start, so four cells over six give all six (the last two are the first two again). Every range picked with Ctrl or Cmd gets the paste, and the whole thing is one undo step with the selection kept. It works for copies made in the grid, for Paste special values, and for text or a table copied from another program (whole copies only). Cut and a transposed paste still land once.
- 4b60abb: A row of keys on top of the on-screen keyboard while a cell is typed in on a phone or tablet. It has the symbols that are buried on a phone keyboard (`= + - * / ^ ( ) , : ; $ " ! % < > &`), a caret that moves left and right, Tab, cancel and accept, AutoSum, and a button that opens the list of functions. The keys type at the caret as the keyboard would and never take focus, so the keyboard stays up. The row sits on the keyboard (it follows `visualViewport`), keeps clear of the home indicator, and the grid scrolls so the cell being typed in stays above it. It shows only where a finger is the main pointer or has touched the grid, never with a mouse. A number cell asks for the number keyboard (with an **ABC** key to get the full one back), and the return key says Done.
  
  `PliSheet` gets `touchBar` (`"auto"`, `true` or `false`) and `renderTouchBar` for keys of your own. `TouchEditBar`, `useViewBox` and `useCoarsePointer` are exported, and `@pli.dev/sheets` exports the plain-text parts: `QUICK_SYMBOLS`, `insertTyped`, `caretAfter`, `startFormula`, `autoSumFormula`, `entryKeyboard` and `numericEntry`.

### Patch Changes

- 257c89d: Holding Ctrl or Cmd and dragging across cells, rows or columns that are already selected now takes them out of the selection, as Excel does, where before the drag added a range on top. The press has to start on something that is selected; whatever the drag covers of the selection comes out, what is around it stays, and the last cell is never removed. Ctrl or Cmd+click on a single selected cell, row or column still takes just that one out, and on the heading of a row or column that a block of cells runs through it takes that row or column out of the block (with A19:G35 selected, row 19 leaves A20:G35), where before it added the whole row. On a Mac, Ctrl+click is also the right-click and opens the cell menu, so Cmd is the key there.
- 909c8ef: The **Saved** indicator is in the same place in every editor: on the right of the title row, before the people and buttons, or at the right edge when there are none. In Documents it was next to the document's name, far from everything else in a wide window; in Sheets, Decks and PDF it came after the avatars.
- 80b9f36: A line break typed in a cell with Alt+Enter (Option+Enter on a Mac) now stays visible after you leave the cell. The break was always kept in the text, but the cell showed it as one line because Wrap text was off. Finishing a cell that holds a line break now turns Wrap text on for it, as Excel does, and the row grows to show both lines. A cell that was set to not wrap, a formula, and text without a line break are left alone, and the wrapping is part of the same undo step as the text. `session.setCell` and `setCells` take a `wrapBreaks` option for this; it is off unless you ask, so loading data does not change any styles.
- 8d650f0: The Wrap text button in the toolbar has a new icon: a line, then a second line that runs on and turns back under itself, the way spreadsheets draw it. It was borrowing the Documents icon for wrapping text around a picture, which did not say "wrap text" in a cell. It is still next to the align buttons, and in the Format menu.
- Updated dependencies [8d650f0]
- Updated dependencies [4b60abb]
- Updated dependencies [4b60abb]
- Updated dependencies [909c8ef]
- Updated dependencies [1dc6bf4]
- Updated dependencies [4b60abb]
- Updated dependencies [80b9f36]
- Updated dependencies [4b60abb]
- Updated dependencies [1dc6bf4]
- Updated dependencies [4b60abb]
  - @pli.dev/react@1.5.0
  - @pli.dev/sheets@1.5.0
  - @pli.dev/core@1.5.0

## 1.4.0

### Minor Changes

- Typing in a dropdown cell narrows its list. In a cell that holds a dropdown, or sits under a list validation, the list opens under the cell as soon as you type and shows only the choices that contain what you typed, without regard to capitals, with those that start with it first. The arrow keys move through the matches, Enter picks the highlighted one, a click picks one, and Escape closes the list and leaves the cell as it was. Where the cell would refuse anything else (a `stop` alert, a strict dropdown) the best match is highlighted ahead, so Enter takes it; where it only warns or accepts, nothing is highlighted until you arrow into the list and Enter keeps what you typed, checked by the validation as before. A "No matches" line shows when nothing fits. The text field is a combobox over a listbox and says which option is active. In a cell that allows several choices the last item typed is what narrows the list. `filterChoices` and `typedFragment` are exported from `@pli.dev/sheets`.
  
  The toolbar also has a font size box, with plus and minus buttons, for the selected cells; a row grows to hold text in a large size unless it has a height of its own.

### Patch Changes

- Updated dependencies
  - @pli.dev/sheets@1.4.0
  - @pli.dev/core@1.4.0
  - @pli.dev/react@1.4.0

## 1.3.0

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @pli.dev/react@1.3.0
  - @pli.dev/core@1.3.0
  - @pli.dev/sheets@1.3.0

## 1.2.0

### Minor Changes

- d455aa5: Rename or remove the built-in menus and items. `menuLabels` on `PliDocument`, `PliSheet`, `PliDeck` and `PliPdf` takes the text a menu or item has now and what to show instead, or `false` to remove it: `menuLabels={{ "File > Download": "Export", "DOCX document (.docx)": "Word file", "Insert > Page break": false }}`. A key is the text as it is, which applies wherever it appears, or a path (`"File > Download"`) for one item. Renamed items keep their action, shortcut and state; removing a submenu's last item removes the submenu, and the lines left over are tidied. It is also the way to translate the menus. `relabelMenus` and the `MenuLabels` type are exported, and `extendMenus` takes the labels as a third argument.
- d455aa5: Take over how files are saved, and keep the default when you want it. `onDownload` on `PliDocument`, `PliSheet`, `PliDeck` and `PliPdf` is now also given `browserDownload()`, the browser's own download, so one function can share a file from a native app and fall back on the web: `onDownload={(file, { browserDownload }) => (native ? share(file) : browserDownload())}`. The new `DownloadProvider` from `@pli.dev/react` sets the function once for every editor inside it, and an editor's own `onDownload` still wins. A function that throws or rejects now shows the person "The file couldn't be saved" with its reason in Documents, Sheets and Decks, as PDF already did. The Documents, Sheets and Decks download types are all `DownloadFile` now.

### Patch Changes

- a482294: "Keep picture in cell" reads the fetched picture's bytes directly, so it works when the response's `Blob` comes from another realm (a web view, a test environment) and could not be wrapped in a `File`.
- Updated dependencies [d455aa5]
- Updated dependencies [d455aa5]
- Updated dependencies [d455aa5]
  - @pli.dev/react@1.2.0
  - @pli.dev/core@1.2.0
  - @pli.dev/sheets@1.2.0

## 1.1.0

### Minor Changes

- Your app can hook its own notifications into comments. Pass `onNotify` where you turn comments on and it is called once for each comment, reply, edit, resolve or reopen, with who should be told and why, after the store has kept it. Pli sends nothing itself. A user directory's `search` is now told which file the comment is in, so it can offer only people who can open it, and its new `open` is called when someone clicks a name or an @mention in a comment.
- The ready-made editors take `extraMenus`, to add items to their menus (a Share under File) and menus of your own (an AI menu), and `filePicker`, to choose files with your own component instead of the browser's chooser. Without them nothing changes.
- The ready-made editors take a `theme` prop (`"auto"`, `"light"` or `"dark"`) so they can match your app, including the menus and dialogs that open outside the editor. Their title rows also take `startActions` (before the name) and `endActions` (after everything else) for your own buttons, next to the existing `actions`.
- The ready-made editors have View > Version history. It lists the versions of the file, shows an older one as it was (read-only, with what changed since), and restores it. Restoring adds a new version and keeps every earlier one. `VersionHistory` can keep versions by itself with `autoSave`, and each editor takes `history`, or `versions` (where they are kept) and `autoSaveVersions`, to set it up.

### Patch Changes

- `@pli.dev/pdf-react` now works with pdf.js 6.2.108 or later, which fixes a high-severity security advisory in pdf.js 5.6.83 and later; pdf.js 5 is no longer supported.
- Updated dependencies
  - @pli.dev/core@1.1.0
  - @pli.dev/react@1.1.0
  - @pli.dev/sheets@1.1.0

## 1.0.0

### Major Changes

- First release. React spreadsheet editor for Pli: a grid, formula bar, toolbar and sheet tabs driven by the @pli.dev/sheets engine.
