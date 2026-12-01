# @pli.dev/pdf-react

## 1.4.0

### Minor Changes

- Fixes to the PDF editor.
  
  - **Thumbnails show each page as it is now**: annotations, retyped text and swapped pictures, applied redactions and form values, after undo and redo and changes from other people, in the sidebar and in Organise pages. An applied redaction now also shows on the page itself before the file is saved.
  - **The properties panel no longer opens by itself**, so editing never moves the page. A dot on the Properties button says it has something to show, and the bar over a selected annotation and the Prepare form bar have a button that opens it. The text bar is now always there while the file can be edited, and has the actions for a picked line of text or picture.
  - **Formatting keys work while you edit text**, in text boxes and in retyped page text: bold, italic, underline, strikethrough (on the selection, or on what you type next), clear, size, alignment of text boxes, and undo inside the field. The saved PDF keeps the formatting, and text boxes read it back. The engine gains `underline`, `strike` and `spans` on text boxes and text edits.
  - Cmd/Ctrl+S and P work while you type: what is typed is kept first. Before, the browser saved or printed the web page.
  - A text box can be reopened with a double click in real browsers (it closed as it opened), and finishing one with the keyboard keeps the focus in the editor.
  
  If your app builds on the editor:
  
  - `rightPanelKey` now only puts a dot on the Properties button. A panel without a key still starts open.
  - The two text editors are `contenteditable` elements (`.pli-pdf-text-editor`, `.pli-edit-editor`), no longer `textarea`s. Styles or tests that expected a `textarea` need updating.
  - If you draw your own `pageOverlay`, pass `thumbnailOverlay` too so thumbnails show it.
  - `PdfViewContext` has `toggleProperties(open?)` and `fileCommand(command)`, and the kits' props include `thumbnailOverlay`.

### Patch Changes

- Updated dependencies
  - @pli.dev/pdf@1.4.0
  - @pli.dev/core@1.4.0
  - @pli.dev/react@1.4.0

## 1.3.0

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @pli.dev/react@1.3.0
  - @pli.dev/core@1.3.0
  - @pli.dev/pdf@1.3.0

## 1.2.0

### Minor Changes

- d455aa5: Rename or remove the built-in menus and items. `menuLabels` on `PliDocument`, `PliSheet`, `PliDeck` and `PliPdf` takes the text a menu or item has now and what to show instead, or `false` to remove it: `menuLabels={{ "File > Download": "Export", "DOCX document (.docx)": "Word file", "Insert > Page break": false }}`. A key is the text as it is, which applies wherever it appears, or a path (`"File > Download"`) for one item. Renamed items keep their action, shortcut and state; removing a submenu's last item removes the submenu, and the lines left over are tidied. It is also the way to translate the menus. `relabelMenus` and the `MenuLabels` type are exported, and `extendMenus` takes the labels as a third argument.
- d455aa5: Take over how files are saved, and keep the default when you want it. `onDownload` on `PliDocument`, `PliSheet`, `PliDeck` and `PliPdf` is now also given `browserDownload()`, the browser's own download, so one function can share a file from a native app and fall back on the web: `onDownload={(file, { browserDownload }) => (native ? share(file) : browserDownload())}`. The new `DownloadProvider` from `@pli.dev/react` sets the function once for every editor inside it, and an editor's own `onDownload` still wins. A function that throws or rejects now shows the person "The file couldn't be saved" with its reason in Documents, Sheets and Decks, as PDF already did. The Documents, Sheets and Decks download types are all `DownloadFile` now.

### Patch Changes

- Updated dependencies [d455aa5]
- Updated dependencies [d455aa5]
- Updated dependencies [d455aa5]
  - @pli.dev/react@1.2.0
  - @pli.dev/core@1.2.0
  - @pli.dev/pdf@1.2.0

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
  - @pli.dev/pdf@1.1.0

## 1.0.0

### Major Changes

- First release. React PDF editor for Pli: thumbnails, continuous and single-page views, text selection and search, outline, annotation tools, page tools and form filling, driven by the @pli.dev/pdf engine.
