import { describe, expect, it } from "vitest";
import { linesOf, paiseFrom, rupeesFrom, slugFrom } from "@/lib/club";
import { wrap } from "@/lib/club-art";
import { clubBoxSchema } from "@/lib/forms";

describe("mail club helpers", () => {
  it.each([["399", 39900], ["399.5", 39950], ["0.07", 7], ["1.15", 115], ["999999.99", 99999999]])("reads %s rupees as exact paise", (typed, paise) => {
    expect(paiseFrom(typed)).toBe(paise);
    expect(paiseFrom(rupeesFrom(paise))).toBe(paise);
  });

  it.each([["Enchanted Post!", "enchanted-post"], ["  Café Méher ", "cafe-meher"], ["डाक", ""], ["A very long name for a club - indeed", "a-very-long-name-for-a-club-in"]])("suggests a link for %s", (name, slug) => {
    expect(slugFrom(name)).toBe(slug);
  });

  it("reads a pasted list", () => {
    expect(linesOf("• Map\n\n - Stamp \nTwo-sided print")).toEqual(["Map", "Stamp", "Two-sided print"]);
  });

  it("wraps words, and cuts only those wider than a line", () => {
    const measure = (text: string) => text.length;
    expect(wrap(measure, "the isle of everblue", 8)).toEqual(["the isle", "of", "everblue"]);
    expect(wrap(measure, "a abcdefghij", 4)).toEqual(["a", "abcd", "efgh", "ij"]);
    expect(wrap(measure, "", 4)).toEqual([]);
  });

  it("wants posting to start after orders close", () => {
    const box = { title: "Box", description: "", items: "", closes_on: "2027-01-10" };
    expect(clubBoxSchema.safeParse({ ...box, posts_on: "2027-01-10" }).success).toBe(false);
    expect(clubBoxSchema.safeParse({ ...box, posts_on: "2027-01-11" }).success).toBe(true);
  });
});
