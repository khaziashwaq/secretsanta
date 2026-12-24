/** 50000 becomes ₹500, and 9250 becomes ₹92.50. Amounts are always whole paise. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new Error("Amounts must be whole paise");
  const digits = paise % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(paise / 100);
}

export type Paise = number | { from: number; to: number };

export const formatAmount = (amount: Paise): string =>
  typeof amount === "number" ? formatPaise(amount) : `${formatPaise(amount.from)} to ${formatPaise(amount.to)}`;

export function addAmounts(a: Paise, b: Paise): Paise {
  if (typeof a === "number" && typeof b === "number") return a + b;
  const [x, y] = [a, b].map((v) => (typeof v === "number" ? { from: v, to: v } : v));
  return { from: x.from + y.from, to: x.to + y.to };
}
