# @pli.dev/sheets

## 1.4.0

### Minor Changes

- Typing in a dropdown cell narrows its list. In a cell that holds a dropdown, or sits under a list validation, the list opens under the cell as soon as you type and shows only the choices that contain what you typed, without regard to capitals, with those that start with it first. The arrow keys move through the matches, Enter picks the highlighted one, a click picks one, and Escape closes the list and leaves the cell as it was. Where the cell would refuse anything else (a `stop` alert, a strict dropdown) the best match is highlighted ahead, so Enter takes it; where it only warns or accepts, nothing is highlighted until you arrow into the list and Enter keeps what you typed, checked by the validation as before. A "No matches" line shows when nothing fits. The text field is a combobox over a listbox and says which option is active. In a cell that allows several choices the last item typed is what narrows the list. `filterChoices` and `typedFragment` are exported from `@pli.dev/sheets`.
  
  The toolbar also has a font size box, with plus and minus buttons, for the selected cells; a row grows to hold text in a large size unless it has a height of its own.

### Patch Changes

- @pli.dev/core@1.4.0
  - @pli.dev/docs@1.4.0

## 1.3.0

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @pli.dev/docs@1.3.0
  - @pli.dev/core@1.3.0

## 1.2.0

### Patch Changes

- Updated dependencies [d455aa5]
  - @pli.dev/docs@1.2.0
  - @pli.dev/core@1.2.0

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
  - @pli.dev/docs@1.1.0

## 1.0.0

### Major Changes

- First release. Pli Sheets: a headless spreadsheet model with Excel-compatible formulas, operations, history and CSV files.
