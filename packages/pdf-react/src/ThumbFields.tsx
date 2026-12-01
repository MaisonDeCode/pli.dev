/**
 * The values of a page's form fields as a still picture, for thumbnails (the page view uses real controls, which have no
 * place in a list of pages). It shows what a field holds, not every detail of its appearance.
 */
import type { ReactNode } from "react";
import { fontStack } from "@pli.dev/core";
import type { FormField, Widget } from "@pli.dev/pdf";
import type { PageContext } from "./extensions";

const labelOf = (field: FormField, value: string): string => field.options?.find((o) => o.value === value)?.label ?? value;

function content(field: FormField, widget: Widget): ReactNode {
  const { w, h } = widget.rect;
  const look = field.appearance ?? {};
  const color = look.color ?? "#000000";
  const family = fontStack(/times/i.test(look.font ?? "") ? "Times" : /cour/i.test(look.font ?? "") ? "Courier" : "Helvetica");
  const size = look.size && look.size > 0 ? look.size : Math.max(4, Math.min(12, h * 0.65));
  const text = (line: string, y: number, align = look.align ?? "left") => (
    <text x={align === "center" ? w / 2 : align === "right" ? w - 2 : 2} y={y} textAnchor={align === "center" ? "middle" : align === "right" ? "end" : "start"} fill={color} style={{ fontFamily: family, fontSize: size, whiteSpace: "pre" }}>
      {line}
    </text>
  );
  const middle = h / 2 + size * 0.35;
  const side = Math.min(w, h);
  switch (field.type) {
    case "checkbox":
      return field.value === true || (typeof field.value === "string" && field.value === widget.on) ? <path d={`M${w / 2 - side * 0.3} ${h / 2}l${side * 0.22} ${side * 0.22}l${side * 0.38} ${-side * 0.44}`} fill="none" stroke={color} strokeWidth={Math.max(1, side * 0.13)} /> : null;
    case "radio":
      return field.value !== null && field.value === widget.on ? <circle cx={w / 2} cy={h / 2} r={side * 0.25} fill={color} /> : null;
    case "text":
    case "dropdown": {
      if (typeof field.value !== "string" || field.value === "") return null;
      const value = field.flags?.password ? "•".repeat(field.value.length) : field.type === "dropdown" ? labelOf(field, field.value) : field.value;
      if (!field.flags?.multiline) return text(value, middle);
      return value.split("\n").map((line, i) => <g key={i}>{text(line, 2 + size + i * size * 1.15)}</g>);
    }
    case "list": {
      const chosen = new Set(Array.isArray(field.value) ? field.value : typeof field.value === "string" ? [field.value] : []);
      return (field.options ?? []).map((o, i) => (
        <g key={o.value}>
          {chosen.has(o.value) && <rect x={0} y={1 + i * size * 1.2} width={w} height={size * 1.2} fill="rgb(26 115 232 / 0.25)" />}
          {text(o.label ?? o.value, 1 + size + i * size * 1.2, "left")}
        </g>
      ));
    }
    case "button":
      return field.caption ? text(field.caption, middle, "center") : null;
    default:
      return null;
  }
}

export function ThumbFields({ ctx }: { ctx: PageContext }): ReactNode {
  return ctx.session.doc.fields.flatMap((field) =>
    field.widgets
      .filter((widget) => widget.page === ctx.page.id)
      .map((widget) => {
        const { x, y, w, h } = widget.rect;
        const look = field.appearance ?? {};
        return (
          // A nested <svg> cuts the text off at the field's edges, with no id to clash with another drawing of the same page.
          <svg key={widget.id} className="pli-pdf-thumb-field" data-thumb-field={field.name} x={x} y={y} width={w} height={h} overflow="hidden">
            {(look.fill || look.border) && <rect x={0} y={0} width={w} height={h} fill={look.fill ?? "none"} stroke={look.border} strokeWidth={look.border ? (look.borderWidth ?? 1) : 0} />}
            {content(field, widget)}
          </svg>
        );
      }),
  );
}
