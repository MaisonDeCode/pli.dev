---
"@pli.dev/sheets": minor
"@pli.dev/sheets-react": minor
---

A row of keys on top of the on-screen keyboard while a cell is typed in on a phone or tablet. It has the symbols that are buried on a phone keyboard (`= + - * / ^ ( ) , : ; $ " ! % < > &`), a caret that moves left and right, Tab, cancel and accept, AutoSum, and a button that opens the list of functions. The keys type at the caret as the keyboard would and never take focus, so the keyboard stays up. The row sits on the keyboard (it follows `visualViewport`), keeps clear of the home indicator, and the grid scrolls so the cell being typed in stays above it. It shows only where a finger is the main pointer or has touched the grid, never with a mouse. A number cell asks for the number keyboard (with an **ABC** key to get the full one back), and the return key says Done.

`PliSheet` gets `touchBar` (`"auto"`, `true` or `false`) and `renderTouchBar` for keys of your own. `TouchEditBar`, `useViewBox` and `useCoarsePointer` are exported, and `@pli.dev/sheets` exports the plain-text parts: `QUICK_SYMBOLS`, `insertTyped`, `caretAfter`, `startFormula`, `autoSumFormula`, `entryKeyboard` and `numericEntry`.
