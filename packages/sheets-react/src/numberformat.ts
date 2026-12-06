import { isDateFormat } from "@pli.dev/sheets";

/** The format with one more or fewer decimals. */
export function stepDecimals(format: string | undefined, delta: number): string {
  const plain = format && /[0#]/.test(format) && !/[ymdhs]/i.test(format.replace(/"[^"]*"|\[[^\]]*\]/g, "")) ? format : "0";
  // Each section (positive, negative, zero) takes the change; the text section has no digits and is left alone.
  return plain
    .split(";")
    .map((section) => {
      const m = /([0#,]*[0#])(?:\.([0#]*))?/.exec(section);
      if (!m) return section;
      const places = Math.max(0, (m[2]?.length ?? 0) + delta);
      return section.slice(0, m.index) + m[1] + (places > 0 ? "." + "0".repeat(places) : "") + section.slice(m.index + m[0].length);
    })
    .join(";");
}

/** A format the dialog offers, with the name it goes by. */
export interface FormatPreset {
  label: string;
  format: string;
}

/** The dates, times and other formats "More formats…" lists, in the groups it shows them. */
export const FORMAT_GROUPS: { title: string; presets: FormatPreset[] }[] = [
  {
    title: "Dates",
    presets: [
      { label: "Short date", format: "m/d/yyyy" },
      { label: "Month, day, year", format: "mm/dd/yyyy" },
      { label: "Month, day, short year", format: "mm/dd/yy" },
      { label: "Day, month, year", format: "dd/mm/yyyy" },
      { label: "Year, month, day", format: "yyyy-mm-dd" },
      { label: "Day, month name, year", format: "d mmm yyyy" },
      { label: "Day, month name, short year", format: "d-mmm-yy" },
      { label: "Month name, day, year", format: "mmmm d, yyyy" },
      { label: "Long date", format: "dddd, mmmm d, yyyy" },
      { label: "Month and year", format: "mmm yyyy" },
    ],
  },
  {
    title: "Times",
    presets: [
      { label: "12-hour", format: "h:mm AM/PM" },
      { label: "12-hour with seconds", format: "h:mm:ss AM/PM" },
      { label: "24-hour", format: "hh:mm" },
      { label: "24-hour with seconds", format: "hh:mm:ss" },
      { label: "Duration", format: "[h]:mm:ss" },
    ],
  },
  {
    title: "Dates and times",
    presets: [
      { label: "Short date and time", format: "m/d/yyyy h:mm" },
      { label: "Year first, 24-hour", format: "yyyy-mm-dd hh:mm:ss" },
      { label: "Day first, 24-hour", format: "dd/mm/yyyy hh:mm" },
      { label: "Month name, 12-hour", format: "d mmm yyyy h:mm AM/PM" },
    ],
  },
  {
    title: "Numbers",
    presets: [
      { label: "Number", format: "#,##0.00" },
      { label: "Integer", format: "#,##0" },
      { label: "Percent", format: "0.00%" },
      { label: "Scientific", format: "0.00E+00" },
      { label: "Currency", format: "$#,##0.00" },
      { label: "Accounting", format: "#,##0.00;(#,##0.00)" },
    ],
  },
];

/** 26 September 2008, 3:59 pm: the date the dialog shows a format with when the cell holds no number. */
export const SAMPLE_SERIAL = 39717 + (15 * 60 + 59) / 1440;

/** Whether two format codes are the same one. Date and time codes don't care about case (`YYYY-MM-DD` is `yyyy-mm-dd`); the rest do. */
export function sameFormat(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = a ?? "";
  const y = b ?? "";
  if (x === y) return true;
  return x.toLowerCase() === y.toLowerCase() && isDateFormat(x);
}

/** The preset a format code is, if it is one. */
export function presetFor(format: string | null | undefined): FormatPreset | undefined {
  return FORMAT_GROUPS.flatMap((g) => g.presets).find((p) => sameFormat(p.format, format));
}
