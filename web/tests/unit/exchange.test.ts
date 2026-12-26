import { describe, expect, it } from "vitest";
import { exchangeSchema, newExchange } from "@/components/exchange/form";
import type { ExchangeCardData, PostageEstimate } from "@/lib/catalog";
import { addDays, dayOf, deadlineOn, formatMoment } from "@/lib/dates";
import { hostOf, limitCheck, parseRupees, placeOf, standing } from "@/lib/exchange";
import { rememberReturnPath, returnPath, forgetReturnPath } from "@/lib/return-path";

describe("dates are India time in any browser", () => {
  // The suite runs once per zone; see package.json.
  it("shows 8 pm in India as 8 pm", () => {
    expect(formatMoment("2027-01-16T14:30:00Z")).toBe("16 Jan, 8:00 pm");
    expect(formatMoment(deadlineOn("2027-01-16"))).toBe("16 Jan, 8:00 pm");
  });
  it("finds the India day around midnight", () => {
    expect(dayOf("2027-01-15T18:29:00Z")).toBe("2027-01-15");
    expect(dayOf("2027-01-15T18:31:00Z")).toBe("2027-01-16");
  });
  it("survives a round trip through the form", () => expect(dayOf(deadlineOn("2027-03-14"))).toBe("2027-03-14"));
  it("counts days across months", () => expect(addDays("2026-12-30", 5)).toBe("2027-01-04"));
});

describe("limitCheck", () => {
  const postage = { from_paise: 7600, to_paise: 9000 } as PostageEstimate;
  it.each([
    [50000, null, null],
    [50000, 70000, null],
    [50000, 59000, "maybe"], // exactly the top of the estimate, and GST is still to come
    [50000, 58000, "maybe"],
    [50000, 57600, "maybe"],
    [50000, 57599, "over"],
  ])("budget %i with limit %s is %s", (budget, limit, expected) => expect(limitCheck(budget, postage, limit)).toBe(expected));
});

it.each([
  ["", null],
  [" ₹1,200 ", 120000],
  ["700", 70000],
  ["7.50", undefined],
  ["-5", undefined],
  ["lots", undefined],
])("reads %j as rupees", (text, paise) => expect(parseRupees(text)).toBe(paise));

it("names a few states and counts the rest", () => {
  expect(placeOf(null)).toBe("Anywhere in India");
  expect(placeOf(["KA", "KL"])).toBe("Karnataka, Kerala");
  expect(placeOf(["KA", "KL", "TN", "GA"])).toBe("Karnataka, Kerala and 2 more states");
});

describe("the form", () => {
  const good = { ...newExchange("2026-12-28"), name: "Books" };
  const problems = (change: object) =>
    exchangeSchema.safeParse({ ...good, ...change }).error?.issues.map((issue) => issue.path[0]) ?? [];
  it("starts with a schedule that works", () => expect(problems({})).toEqual([]));
  it.each([
    [{ voting_deadline: "2027-01-06" }, "voting_deadline"],
    [{ matching_at: "2027-01-11" }, "matching_at"],
    [{ dispatch_deadline: "2027-01-17" }, "dispatch_deadline"],
    [{ delivery_deadline: "2027-01-22" }, "delivery_deadline"],
    [{ region: "some" }, "allowed_states"],
    [{ max_participants: 4 }, "max_participants"],
    [{ min_participants: Number.NaN }, "min_participants"],
    [{ budgets: [30000] }, "budgets"],
  ])("%j is refused", (change, field) => expect(problems(change)).toContain(field));
});

it("remembers where someone was going, for a day", () => {
  rememberReturnPath("/exchanges/a");
  expect(returnPath()).toBe("/exchanges/a");
  forgetReturnPath("/elsewhere");
  expect(returnPath()).toBe("/exchanges/a");
  localStorage.setItem("return-path", JSON.stringify({ path: "/exchanges/a", at: Date.now() - 90_000_000 }));
  expect(returnPath()).toBeNull();
  localStorage.setItem("return-path", "nonsense");
  expect(returnPath()).toBeNull();
});

it("says why an exchange was cancelled without mentioning anyone", () => {
  expect(standing({ status: "cancelled", cancel_reason: "no_match", winning_amount_paise: null } as ExchangeCardData)).toBe("Cancelled, because we couldn't match everyone.");
});

it("names where a link goes", () => {
  expect(hostOf("https://www.example.com/a?b=c")).toBe("example.com");
});
