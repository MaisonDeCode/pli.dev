import { describe, expect, it } from "vitest";
import { filterChoices, typedFragment } from "../src";

describe("filtering the choices of a dropdown by what is typed", () => {
  const fruit = ["Apple", "Pineapple", "Grape", "Apricot", "Banana"];

  it("keeps every choice when nothing is typed", () => {
    expect(filterChoices(fruit, "")).toEqual(fruit);
    expect(filterChoices(fruit, "   ")).toEqual(fruit);
  });

  it("matches anywhere in a choice without minding case, with those that start with the text first", () => {
    expect(filterChoices(fruit, "ap")).toEqual(["Apple", "Apricot", "Pineapple", "Grape"]);
    expect(filterChoices(fruit, "APPLE")).toEqual(["Apple", "Pineapple"]);
    expect(filterChoices(fruit, "nan")).toEqual(["Banana"]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterChoices(fruit, "zzz")).toEqual([]);
    expect(filterChoices([], "a")).toEqual([]);
  });

  it("leaves out a choice that is listed twice", () => {
    expect(filterChoices(["red", "green", "Red", "red"], "r")).toEqual(["red", "green"]);
  });

  it("matches choices that are more than text, on every text given", () => {
    const options = [{ value: "td", label: "To do" }, { value: "dn", label: "Done" }];
    const textOf = (o: { value: string; label: string }) => [o.label, o.value];
    expect(filterChoices(options, "do", textOf).map((o) => o.value)).toEqual(["dn", "td"]);
    expect(filterChoices(options, "dn", textOf).map((o) => o.value)).toEqual(["dn"]);
  });
});

describe("the part of a cell's text that is being typed as a choice", () => {
  it("is all of it unless the cell holds several choices", () => {
    expect(typedFragment("red, gr", false)).toBe("red, gr");
    expect(typedFragment("red, gr", true)).toBe("gr");
    expect(typedFragment("red, ", true)).toBe("");
    expect(typedFragment("re", true)).toBe("re");
    expect(typedFragment("red; gr", true, "; ")).toBe("gr");
  });
});
