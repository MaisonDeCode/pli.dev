/**
 * What is drawn over a thumbnail's picture. The picture under it is the page as the file has it; everything a person (or
 * someone else in the room) did to the page is in the document's JSON, and these layers draw it the way the page view does:
 * annotations, highlights, retyped text and swapped pictures, applied redactions and form values. They are SVG in page
 * space, so a change draws only the layers of the page it touched, and the picture is not rendered again.
 */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FormField, Page, PdfSession } from "@pli.dev/pdf";
import type { PageContext } from "./extensions";
import { layerTransform, type PageFrame } from "./geometry";

export interface ThumbLayerSource {
  session: PdfSession;
  /** SVG in page space, as `pageOverlay`, but a still picture: nothing in it can be picked or typed in. */
  overlay?: (ctx: PageContext) => ReactNode;
  /** The same, multiplied with the page (highlights). */
  blend?: (ctx: PageContext) => ReactNode;
}

/** While changes keep coming (typing in a form field), a thumbnail is brought up to date at most this often, in ms. */
export const THUMB_REFRESH_MS = 250;

/** The value, held back while it changes quickly: the first change shows at once, later ones at most every `ms`. */
function useThrottled<T>(value: T, ms: number): T {
  const [shown, setShown] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    if (Object.is(value, shown)) return;
    const wait = last.current + ms - Date.now();
    const show = () => {
      last.current = Date.now();
      setShown(() => value);
    };
    if (wait <= 0) return show();
    const timer = setTimeout(show, wait);
    return () => clearTimeout(timer);
  }, [value, shown, ms]);
  return shown;
}

/** The form fields that have a box on each page. */
export function fieldsByPage(fields: readonly FormField[]): ReadonlyMap<string, readonly FormField[]> {
  const out = new Map<string, FormField[]>();
  for (const field of fields) {
    for (const page of new Set(field.widgets.map((w) => w.page))) {
      const list = out.get(page);
      if (list) list.push(field);
      else out.set(page, [field]);
    }
  }
  return out;
}

const NO_FIELDS: readonly FormField[] = [];

/** The same fields, as long as none of the page's own changed (another page's field changing gives the document a new list). */
function useSameList<T>(list: readonly T[]): readonly T[] {
  const held = useRef(list);
  if (held.current !== list && (held.current.length !== list.length || list.some((item, i) => item !== held.current[i]))) held.current = list;
  return held.current;
}

interface Props {
  source: ThumbLayerSource;
  page: Page;
  index: number;
  rotation: number;
  /** CSS pixels per point of the thumbnail. */
  scale: number;
  fields?: readonly FormField[];
}

const Drawings = memo(
  function Drawings({ source, page, index, rotation, scale }: Props & { stamp: unknown }) {
    const frame: PageFrame = { width: page.width, height: page.height, rotation, scale };
    const ctx: PageContext = { session: source.session, readOnly: true, page, index, width: page.width, height: page.height, rotation, scale, frame };
    const svg = { width: page.width, height: page.height, viewBox: `0 0 ${page.width} ${page.height}`, style: { transform: layerTransform(frame) }, "aria-hidden": true, focusable: false } as const;
    return (
      <>
        {source.blend && (
          <svg className="pli-pdf-thumb-layer pli-pdf-thumb-blend" {...svg}>
            {source.blend(ctx)}
          </svg>
        )}
        {source.overlay && (
          <svg className="pli-pdf-thumb-layer" {...svg}>
            {source.overlay(ctx)}
          </svg>
        )}
      </>
    );
  },
  (a, b) => a.stamp === b.stamp && a.rotation === b.rotation && a.scale === b.scale && a.index === b.index && a.source.session === b.source.session && a.source.overlay === b.source.overlay && a.source.blend === b.source.blend,
);

/** The layers of one thumbnail, drawn again only when this page, or a form field on it, changes. */
export function ThumbLayers(props: Props): ReactNode {
  const fields = useSameList(props.fields ?? NO_FIELDS);
  const now = useMemo(() => ({ page: props.page, fields }), [props.page, fields]);
  const shown = useThrottled(now, THUMB_REFRESH_MS);
  return <Drawings {...props} page={shown.page} stamp={shown} />;
}
