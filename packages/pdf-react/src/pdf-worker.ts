/**
 * The pdf.js worker under Pli's own name (`@pli.dev/pdf-react/pdf-worker`), so an app does not have to install `pdfjs-dist`
 * or import from it. Give your bundler this module as a worker and pass the address it makes to `pdfjsRenderer`:
 *
 *     // Vite
 *     import workerSrc from "@pli.dev/pdf-react/pdf-worker?worker&url";
 *     const renderer = pdfjsRenderer({ workerSrc });
 *
 * It is the worker of the same `pdfjs-dist` that this package loads, so the two can't get out of step.
 */
import "pdfjs-dist/build/pdf.worker.min.mjs";
