---
"@pli.dev/pdf-react": patch
---

Handwriting, signatures and other filled shapes in PDF pages no longer come out with holes in them. pdf.js can carry the "even-odd" fill setting of a shape that lies off the page over to the next shape it draws, which punched holes wherever that shape crossed itself, most visibly at the ends and loops of pen strokes. `pdfjsRenderer` now fills every shape the way the file says.
