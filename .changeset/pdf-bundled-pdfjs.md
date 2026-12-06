---
"@pli.dev/pdf-react": minor
---

pdf.js is now installed with `@pli.dev/pdf-react`. `pdfjs-dist` was an optional peer dependency you added yourself; it is a normal dependency, so `npm install @pli.dev/pdf @pli.dev/pdf-react` is all a PDF app needs. A new entry point, `@pli.dev/pdf-react/pdf-worker`, is the pdf.js worker under Pli's name: with Vite, `import workerSrc from "@pli.dev/pdf-react/pdf-worker?worker&url"` and pass it to `pdfjsRenderer({ workerSrc })`. An app that already has `pdfjs-dist` and imports the worker from it keeps working while the two versions match.
