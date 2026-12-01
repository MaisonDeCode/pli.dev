# @pli.dev/sheets-react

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
