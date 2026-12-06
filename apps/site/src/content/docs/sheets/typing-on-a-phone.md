---
title: Typing on a phone or tablet
description: The row of keys above the on-screen keyboard in Pli.Sheets: symbols, caret, Tab, AutoSum and the list of functions, one tap away.
---

A phone keyboard hides the things a spreadsheet needs. The `=` sign, the brackets, `:` and `$` sit behind a second or third page of keys, and there are no arrow keys to move the caret. So while a cell is being typed in on a phone or a tablet, `PliSheet` puts a thin row of keys on top of the on-screen keyboard.

From left to right:

| Key | What it does |
|---|---|
| **✕** | Throws the entry away |
| **◀ ▶** | Move the caret one character left or right |
| **Tab** | Finishes the entry and moves to the cell on the right |
| **ƒx** | Opens a list of functions. If what you typed isn't a formula yet, it puts an `=` in front |
| **Σ** | AutoSum: types `=SUM(` and the run of numbers above the cell, or to its left when there are none above |
| **= + - * / ^ ( ) , : ; $ " ! % < > &** | Type that symbol where the caret is |
| **✓** | Finishes the entry and stays on the cell |

The row scrolls sideways. The cross and the tick stay at its ends, so they are always there.

The keys type at the caret as the keyboard would, so undo, the help for the formula you are writing and other people's view of your typing all work the same way. Tapping a cell while you type a formula still puts its address in. The keys never take focus away from the cell, so the keyboard doesn't close when you press one.

A few more things happen on their own:

- When the cell already holds a number (and isn't formatted as a date, a time or text), the number keyboard comes up, and the row gets an **ABC** key that switches back to the full one. It goes away as soon as you type something that isn't a plain number, such as `=` from the row.
- The keyboard's return key says **Done**. Pressing it finishes the entry and moves down, as Enter does.
- The grid scrolls, if it has to, so the cell you are typing in stays above the row.

## When it shows

It shows only while a cell is being typed in, and only on a device where a finger is the main pointer (or once a finger has touched the grid). It never shows for someone using a mouse. A narrow window on a desktop doesn't get it, since a desktop has no on-screen keyboard to sit on.

Where the row sits comes from `window.visualViewport`, which is how iOS Safari and Android Chrome say how much of the page the keyboard leaves. The row stays on top of the keyboard when the keyboard opens, closes, or the device turns, and keeps clear of the home indicator when there is no keyboard. Browsers that shrink the page itself for the keyboard (Chrome on Android with `interactive-widget=resizes-content`) work too, because nothing is covered then. Pli doesn't switch on the browser's `VirtualKeyboard` API, which would change how the whole page behaves for your app.

## Turning it off, or changing it

```tsx
<PliSheet session={session} touchBar={false} />   {/* never */}
<PliSheet session={session} touchBar />           {/* always while typing, even with a mouse */}
```

`touchBar` is `"auto"` unless you say otherwise. To use keys of your own, give `renderTouchBar` a function. It is called with the tools the standard keys use, and what it returns is shown in place of them, in the same place on top of the keyboard:

```tsx
<PliSheet
  session={session}
  renderTouchBar={(tools) => (
    <>
      <button type="button" onClick={() => tools.insert("SUM(", 0)}>SUM</button>
      <button type="button" onClick={() => tools.moveCaret(-1)}>◀</button>
      <button type="button" onClick={tools.accept}>Done</button>
    </>
  )}
/>
```

`tools` has `insert(text, back?)` (types at the caret; `back` leaves the caret that many characters before the end), `moveCaret(-1 | 1)`, `next()`, `accept()`, `cancel()`, `autoSum()`, `toggleFunctions()`, `toggleKeyboard()` and the current `text`. Your keys should stop a press from taking focus, as the standard ones do: call `preventDefault()` on `pointerdown` and `mousedown`. `TouchEditBar`, `useViewBox` and `useCoarsePointer` are exported too, for building your own screen around the same parts.

The engine has the plain-text parts, without React, in `@pli.dev/sheets`: `QUICK_SYMBOLS`, `insertTyped`, `caretAfter`, `startFormula`, `autoSumFormula`, `entryKeyboard` and `numericEntry`.

## Not checked yet

The row is tested with synthetic events in jsdom, and was tried in a browser with touch emulation and with the visual viewport faked to the height a keyboard leaves. In Safari on an iPad simulator it showed and typed, but that simulator would not bring up its on-screen keyboard, so the row has not been seen on a real iOS keyboard, in landscape, or on Android. It has not been tried with other keyboards or an input method editor, with a split or floating iPad keyboard, or with a hardware keyboard attached (the row shows anyway, since a page can't tell). The list is on the [roadmap](/sheets/roadmap/).
