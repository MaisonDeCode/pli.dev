---
"@pli.dev/pdf-react": patch
---

Table borders in PDF pages are drawn solid, with their corners closed. Many programs make them from thin filled rectangles rather than strokes (macOS Quartz, Word and Excel among them), and pdf.js smoothed those into grey lines with a light notch where one ends and the next begins. `pdfjsRenderer` now paints a filled rectangle up to 1.25 pt thick, and at least three times as long as it is thick, on whole screen pixels, at every zoom, keeping the file's paint order, colour and clipping. Thumbnails and pages exported as pictures are drawn the same way.
