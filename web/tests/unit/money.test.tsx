import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PriceBreakdown } from "@/components/money/price-breakdown";
import { addAmounts, formatPaise } from "@/lib/money";

afterEach(cleanup);

describe("formatPaise", () => {
  it.each([
    [0, "₹0"],
    [50000, "₹500"],
    [9250, "₹92.50"],
    [5, "₹0.05"],
    [12345600, "₹1,23,456"],
  ])("%i paise is %s", (paise, text) => expect(formatPaise(paise)).toBe(text));

  it("refuses fractions of a paisa", () => expect(() => formatPaise(10.5)).toThrow());
});

it("adds a fixed amount to a range", () => {
  expect(addAmounts(100, { from: 1, to: 5 })).toEqual({ from: 101, to: 105 });
});

describe("PriceBreakdown", () => {
  it("says so when the courier did not state the tax, instead of showing zero", () => {
    render(<PriceBreakdown giftBudget={50000} shipping={7600} priceKind="simulated" tax={null} platformFee={0} />);
    expect(screen.getByText("Extra, not stated")).toBeTruthy();
    expect(screen.getByText("₹576 + tax")).toBeTruthy();
    expect(screen.getByText("Simulated price")).toBeTruthy();
  });

  it("adds everything when all parts are known", () => {
    render(<PriceBreakdown giftBudget={50000} shipping={7600} priceKind="live_quote" tax={1368} platformFee={500} />);
    expect(screen.getByText("₹594.68")).toBeTruthy();
  });
});
