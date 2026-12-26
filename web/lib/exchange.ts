import { states, type ExchangeCardData, type PostageEstimate, type StateCode } from "./catalog";
import { formatDay, formatMoment } from "./dates";
import { formatPaise, type Paise } from "./money";

export const postageOf = (postage: PostageEstimate): Paise =>
  postage.from_paise === postage.to_paise ? postage.from_paise : { from: postage.from_paise, to: postage.to_paise };

export function budgetList(amounts: number[]): string {
  const text = amounts.map(formatPaise);
  return text.length < 2 ? text.join("") : `${text.slice(0, -1).join(", ")} or ${text.at(-1)}`;
}

export function placeOf(allowed: StateCode[] | null): string {
  if (!allowed) return "Anywhere in India";
  const names = allowed.map((code) => states[code]);
  return names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more states`;
}

/**
 * Compares a budget with someone's own limit. The estimate leaves out GST, so reaching the limit
 * exactly already counts as "maybe".
 */
export function limitCheck(budget: number, postage: PostageEstimate, limit: number | null): "over" | "maybe" | null {
  if (limit === null) return null;
  if (budget + postage.from_paise > limit) return "over";
  return budget + postage.to_paise >= limit ? "maybe" : null;
}

/** One sentence on where an exchange stands. */
export function standing(exchange: ExchangeCardData, now = new Date()): string {
  const { dates, status } = exchange;
  const budget = exchange.winning_amount_paise === null ? "" : `The budget is ${formatPaise(exchange.winning_amount_paise)}.`;
  switch (status) {
    case "open":
      return `Joining closes ${formatMoment(dates.join_deadline)}.`;
    case "voting":
      return `Joining has closed. Voting closes ${formatMoment(dates.voting_deadline)}.`;
    case "review":
      return new Date(dates.matching_at) > now
        ? `${budget} Boxes are packed and matched on ${formatDay(dates.matching_at)}.`
        : `${budget} Waiting to be matched.`;
    case "matched":
      return `${budget} Post boxes by ${formatDay(dates.dispatch_deadline)}.`;
    case "completed":
      return "Finished.";
    case "cancelled":
      return {
        too_few_people: "Cancelled, because there weren't enough people.",
        admin: "Cancelled by us, because it broke our rules or put people at risk.",
        no_match: "Cancelled, because we couldn't match everyone.",
        creator: "Cancelled by the person who created it.",
      }[exchange.cancel_reason ?? "creator"];
  }
}

/** "650" or "₹1,200" to paise. null when empty, undefined when it isn't an amount. */
export function parseRupees(text: string): number | null | undefined {
  const digits = text.replace(/[₹,\s]/g, "");
  if (!digits) return null;
  return /^\d{1,6}$/.test(digits) ? Number(digits) * 100 : undefined;
}

/** "shop.example.com", for telling people where a link goes before they follow it. */
export const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
