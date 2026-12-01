import { describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { choiceSourceOf, matchingChoices, startingMatch, stepMatch } from "../src/typedChoices";

const make = () => {
  const s = new SheetSession(createWorkbook("t", ["Sheet1", "Lists"]));
  s.setValues("Lists", "A1", [["Red"], ["Green"], ["Dark red"], ["Blue"]]);
  return s;
};

describe("the list under a dropdown cell being typed into", () => {
  it("has the choices of a list rule, read from a range", () => {
    const s = make();
    s.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["B1"] });
    const source = choiceSourceOf(s, "Sheet1", "B1")!;
    expect(source.options.map((o) => o.value)).toEqual(["Red", "Green", "Dark red", "Blue"]);
    expect(matchingChoices(source, "red").map((o) => o.value)).toEqual(["Red", "Dark red"]);
    expect(matchingChoices(source, "zz")).toEqual([]);
    expect(choiceSourceOf(s, "Sheet1", "C1")).toBeNull();
  });

  it("has the choices of a dropdown cell, matched on their labels too", () => {
    const s = make();
    s.setControl("Sheet1", "A1", { type: "dropdown", options: [{ value: "td", label: "To do" }, { value: "dn", label: "Done" }] });
    const source = choiceSourceOf(s, "Sheet1", "A1")!;
    expect(matchingChoices(source, "do").map((o) => o.value)).toEqual(["dn", "td"]);
    expect(matchingChoices(source, "td").map((o) => o.value)).toEqual(["td"]);
  });

  it("has no list when the arrow is hidden, or the control is not a dropdown", () => {
    const s = make();
    s.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["B1"], hideArrow: true });
    s.setControl("Sheet1", "A1", { type: "checkbox" });
    expect(choiceSourceOf(s, "Sheet1", "B1")).toBeNull();
    expect(choiceSourceOf(s, "Sheet1", "A1")).toBeNull();
  });

  it("filters on the last item of a cell that takes several", () => {
    const s = make();
    s.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["B1"], multiple: true });
    const source = choiceSourceOf(s, "Sheet1", "B1")!;
    expect(matchingChoices(source, "Red, bl").map((o) => o.value)).toEqual(["Blue"]);
  });

  it("highlights the best match only where anything else would be refused, or the text is exactly a choice", () => {
    const s = make();
    s.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["B1"] });
    s.addValidation("Sheet1", { kind: "list", source: "Lists!$A$1:$A$4", ranges: ["C1"], alert: "warning" });
    const strict = choiceSourceOf(s, "Sheet1", "B1")!;
    const loose = choiceSourceOf(s, "Sheet1", "C1")!;
    expect(strict.strict).toBe(true);
    expect(loose.strict).toBe(false);
    expect(startingMatch(matchingChoices(strict, "re"), strict, "re")).toBe(0);
    expect(startingMatch(matchingChoices(loose, "re"), loose, "re")).toBe(-1);
    expect(startingMatch(matchingChoices(loose, "dark RED"), loose, "dark RED")).toBe(0);
    expect(startingMatch([], strict, "zz")).toBe(-1);
    expect(startingMatch(matchingChoices(strict, ""), strict, "")).toBe(-1);
  });

  it("steps through the matches and round the ends", () => {
    expect(stepMatch(-1, 3, "ArrowDown")).toBe(0);
    expect(stepMatch(-1, 3, "ArrowUp")).toBe(2);
    expect(stepMatch(2, 3, "ArrowDown")).toBe(0);
    expect(stepMatch(0, 3, "ArrowUp")).toBe(2);
    expect(stepMatch(0, 0, "ArrowDown")).toBe(-1);
  });
});
