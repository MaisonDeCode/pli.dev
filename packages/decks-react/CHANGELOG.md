# @pli.dev/decks-react

## 1.5.0

### Minor Changes

- 4b60abb: Add video to Pli.Decks. **Insert > Video > From a link…** adds a YouTube video (watch, share, embed, shorts and live links), a Vimeo video (including private links with a hash) or a link to a `.mp4`, `.webm`, `.ogv`, `.m4v` or `.mov` file. The video is an element with its link, a poster (YouTube's or Vimeo's thumbnail, found without a key; a plain placeholder if it can't be had), a size and a position, so it moves, resizes, copies, pastes, undoes and live-edits like any other element. Click it on the slide, or press its play button in the slideshow, and it plays where it is, in a sandboxed embedded player (YouTube, Vimeo) or a `<video>` with controls (files); it stops when the slide changes. Nothing is loaded from a provider until someone plays a video.
  
  `PliDeck` gets a `video` prop: `false` turns it off, and `{ providers, upload, poster, renderPlayer }` limits the kinds of link, adds Upload from computer…, finds posters your way, or plays with your own player. When a page's Content-Security-Policy blocks the player, the slide says so and links to the video instead of staying empty; `VIDEO_HOSTS` and `videoCspHosts()` list the hosts to allow.
  
  The engine gets `DeckSession.addVideo` and `updateVideo`, `parseVideoUrl`, `videoLinkProblem`, `videoPlayerUrl`, `fetchVideoPoster` and `placeholderPoster`. Only `https:` links (`http:` for a direct file) from the real YouTube and Vimeo hosts are ever played, and every link is checked when it is added, when a deck is opened and when a PowerPoint file is read.
  
  PPTX files: online and linked videos are read as videos (the poster comes from the file), and videos are written the way PowerPoint writes an online video, with the poster, the link and the click-to-play action. A video stored inside a PowerPoint file keeps its picture, with a warning. PDF files draw the poster with a play button, as a link to the video.

### Patch Changes

- 909c8ef: The **Saved** indicator is in the same place in every editor: on the right of the title row, before the people and buttons, or at the right edge when there are none. In Documents it was next to the document's name, far from everything else in a wide window; in Sheets, Decks and PDF it came after the avatars.
- Updated dependencies [8d650f0]
- Updated dependencies [4b60abb]
- Updated dependencies [909c8ef]
- Updated dependencies [4b60abb]
  - @pli.dev/react@1.5.0
  - @pli.dev/decks@1.5.0
  - @pli.dev/core@1.5.0

## 1.4.0

### Patch Changes

- @pli.dev/core@1.4.0
  - @pli.dev/decks@1.4.0
  - @pli.dev/react@1.4.0

## 1.3.0

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @pli.dev/react@1.3.0
  - @pli.dev/core@1.3.0
  - @pli.dev/decks@1.3.0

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
  - @pli.dev/decks@1.2.0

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
  - @pli.dev/decks@1.1.0

## 1.0.0

### Major Changes

- First release. React slide editor for Pli: filmstrip, canvas, toolbar, speaker notes and present mode driven by the @pli.dev/decks engine.
