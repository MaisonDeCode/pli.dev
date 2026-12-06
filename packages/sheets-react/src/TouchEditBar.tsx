import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { QUICK_SYMBOLS } from "@pli.dev/sheets";

/** What the bar above a phone's keyboard can do to the cell being typed. Handed to `renderTouchBar` so a bar of your own can use it. */
export interface TouchBarTools {
  /** The text typed so far. */
  text: string;
  /** Types text at the caret (in place of the selection), the way the keyboard would; `back` leaves the caret that many characters before the end of it. */
  insert(text: string, back?: number): void;
  /** Moves the caret one character left or right. */
  moveCaret(step: -1 | 1): void;
  /** Finishes the entry and moves to the next cell to the right (Tab). */
  next(): void;
  /** Finishes the entry and stays on the cell. */
  accept(): void;
  /** Throws the entry away. */
  cancel(): void;
  /** Types a sum of the numbers above or to the left. */
  autoSum(): void;
  /** Whether the list of functions is open, and a way to open or close it. */
  functionsOpen: boolean;
  toggleFunctions(): void;
  /** The keyboard being asked for. `toggleKeyboard` swaps between the numbers-and-point one and the full one. */
  keyboard: "decimal" | "text";
  toggleKeyboard(): void;
}

/** Where the visible part of the page is, which the on-screen keyboard shrinks. */
export interface ViewBox {
  /** How far the bottom of the visible part is above the bottom of the page (what the keyboard covers). */
  bottom: number;
  /** Left edge and width of the visible part, and the page zoom. */
  left: number;
  width: number;
  top: number;
  height: number;
  scale: number;
  /** Whether it looks like a keyboard is up (a good part of the page is covered). */
  keyboard: boolean;
}

/**
 * Follows the visual viewport (the part of the page that is on screen, which an on-screen keyboard shrinks) while `active`.
 * `visualViewport` is used because it is how iOS Safari reports its keyboard, and Android Chrome too; when a browser instead resizes
 * the page itself, the numbers come out the same (nothing is covered). Null where the browser doesn't have it.
 */
export function useViewBox(active: boolean): ViewBox | null {
  const [box, setBox] = useState<ViewBox | null>(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!active || !vv) {
      setBox(null);
      return;
    }
    const read = () => {
      const page = document.documentElement.clientHeight || window.innerHeight;
      const bottom = Math.max(0, Math.round(page - (vv.offsetTop + vv.height)));
      const next: ViewBox = { bottom, left: Math.round(vv.offsetLeft), width: Math.round(vv.width), top: Math.round(vv.offsetTop), height: Math.round(vv.height), scale: vv.scale || 1, keyboard: bottom > 80 || page - vv.height > 80 };
      setBox((was) => (was && was.bottom === next.bottom && was.left === next.left && was.width === next.width && was.top === next.top && was.height === next.height && was.scale === next.scale && was.keyboard === next.keyboard ? was : next));
    };
    read();
    vv.addEventListener("resize", read);
    vv.addEventListener("scroll", read);
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    return () => {
      vv.removeEventListener("resize", read);
      vv.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
    };
  }, [active]);
  return box;
}

/** Whether the main pointer is a finger, where there is no mouse to show the bar's keys are not wanted. */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches);
  useEffect(() => {
    const query = window.matchMedia?.("(pointer: coarse)");
    if (!query) return;
    const read = () => setCoarse(query.matches);
    read();
    query.addEventListener?.("change", read);
    return () => query.removeEventListener?.("change", read);
  }, []);
  return coarse;
}

/** What a screen reader says for each symbol. */
const SYMBOL_NAMES: Record<string, string> = {
  "=": "equals",
  "+": "plus",
  "-": "minus",
  "*": "times",
  "/": "divide",
  "^": "power",
  "(": "open bracket",
  ")": "close bracket",
  ",": "comma",
  ":": "colon",
  ";": "semicolon",
  $: "dollar",
  '"': "quote",
  "!": "exclamation mark",
  "%": "percent",
  "<": "less than",
  ">": "greater than",
  "&": "ampersand",
};

/** The keys press without taking the keyboard's focus from the cell being typed. */
const keepFocus = {
  onPointerDown: (e: PointerEvent) => e.preventDefault(),
  onMouseDown: (e: MouseEvent) => e.preventDefault(),
};

function Key({ label, children, wide, onPress, pressed, className }: { label: string; children: ReactNode; wide?: boolean; onPress(): void; pressed?: boolean; className?: string }) {
  return (
    <button type="button" className={`pli-touchkey${wide ? " pli-touchkey-wide" : ""}${className ? ` ${className}` : ""}`} aria-label={label} title={label} aria-pressed={pressed} {...keepFocus} onClick={onPress}>
      {children}
    </button>
  );
}

export interface TouchEditBarProps {
  tools: TouchBarTools;
  /** Where the bar sits: the visible part of the page. */
  view: ViewBox | null;
  /** Help for the formula being typed (the list of completions, or the syntax of the function the caret is in), shown above the keys. */
  panel?: ReactNode;
  /** Your own keys in place of the standard row (see `renderTouchBar`). */
  children?: ReactNode;
  /** The element, for measuring how much room the bar takes. */
  barRef?: RefObject<HTMLDivElement | null>;
}

/**
 * The keys above a phone's keyboard while a cell is typed into: the symbols that are buried on a phone keyboard, a caret that
 * moves left and right, Tab, cancel and accept, AutoSum, and the list of functions. The keys never take focus, so the keyboard
 * stays up and the caret stays where it is.
 */
export function TouchEditBar({ tools, view, panel, children, barRef }: TouchEditBarProps) {
  const own = useRef<HTMLDivElement>(null);
  const ref = barRef ?? own;
  const style: CSSProperties = view
    ? { left: view.left, bottom: view.bottom, width: view.width * view.scale, ...(view.scale !== 1 ? { transform: `scale(${1 / view.scale})`, transformOrigin: "left bottom" } : {}) }
    : { left: 0, bottom: 0, width: "100%" };
  return (
    <div
      ref={ref}
      className="pli-touchbar"
      style={style}
      data-keyboard={view?.keyboard ? "" : undefined}
      data-short={view && view.height < 560 ? "" : undefined}
      onMouseDown={keepFocus.onMouseDown}
    >
      {panel && <div className="pli-touchbar-panel">{panel}</div>}
      <div className="pli-touchbar-row" role="toolbar" aria-label="Typing shortcuts" aria-orientation="horizontal">
        {children ?? (
          <>
            <Key label="Cancel entry" className="pli-touchkey-cancel" onPress={tools.cancel}>
              <span aria-hidden="true">✕</span>
            </Key>
            <div className="pli-touchbar-scroll">
              <Key label="Move left" onPress={() => tools.moveCaret(-1)}>
                <span aria-hidden="true">◀</span>
              </Key>
              <Key label="Move right" onPress={() => tools.moveCaret(1)}>
                <span aria-hidden="true">▶</span>
              </Key>
              <Key label="Next cell" wide onPress={tools.next}>
                <span aria-hidden="true">Tab</span>
              </Key>
              {tools.keyboard === "decimal" && (
                <Key label="Show the full keyboard" wide onPress={tools.toggleKeyboard}>
                  <span aria-hidden="true">ABC</span>
                </Key>
              )}
              <Key label="Functions" wide pressed={tools.functionsOpen} onPress={tools.toggleFunctions}>
                <span aria-hidden="true">
                  <i>ƒ</i>x
                </span>
              </Key>
              <Key label="AutoSum" onPress={tools.autoSum}>
                <span aria-hidden="true">Σ</span>
              </Key>
              <span className="pli-touchbar-sep" aria-hidden="true" />
              {QUICK_SYMBOLS.map((s) => (
                <Key key={s} label={SYMBOL_NAMES[s] ?? s} onPress={() => tools.insert(s)}>
                  <span aria-hidden="true">{s}</span>
                </Key>
              ))}
            </div>
            <Key label="Accept entry" className="pli-touchkey-accept" onPress={tools.accept}>
              <span aria-hidden="true">✓</span>
            </Key>
          </>
        )}
      </div>
    </div>
  );
}

/** Keeps the bar's height known to the page: calls `onHeight` with it as it changes. */
export function useBarHeight(ref: RefObject<HTMLElement | null>, active: boolean, onHeight: (px: number) => void): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    onHeight(el.offsetHeight);
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => onHeight(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ref]);
}
