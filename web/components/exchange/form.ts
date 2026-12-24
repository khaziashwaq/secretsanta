import { z } from "zod";
import type { CoverKey, ExchangeDetail, StateCode, Theme } from "@/lib/catalog";
import { addDays, dayOf, deadlineOn } from "@/lib/dates";

export const DATE_FIELDS = ["join_deadline", "voting_deadline", "matching_at", "dispatch_deadline", "delivery_deadline"] as const;

/** What each step of the form asks for, in order. */
export const STEPS = [
  { title: "The idea", fields: ["name", "description", "theme", "cover_key"] },
  { title: "Who can join", fields: ["visibility", "region", "allowed_states", "min_participants", "max_participants"] },
  { title: "Budgets", fields: ["budgets"] },
  { title: "Dates", fields: DATE_FIELDS },
] as const;

const people = z.number("Enter a number.").int("Enter a whole number.").min(3, "At least 3, or there's no secret.").max(500, "At most 500.");
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/, "Choose a date.");
const daysApart = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

export const exchangeSchema = z
  .object({
    name: z.string().trim().min(3, "Use at least 3 characters.").max(80, "Use at most 80 characters."),
    description: z.string().trim().max(600, "Use at most 600 characters."),
    theme: z.string(),
    cover_key: z.string(),
    visibility: z.enum(["public", "private"]),
    region: z.enum(["all", "some"]),
    allowed_states: z.array(z.string()),
    min_participants: people,
    max_participants: people,
    budgets: z
      .array(z.number())
      .min(2, "Offer at least 2 budgets, so there's something to vote on.")
      .max(5, "Offer at most 5 budgets."),
    join_deadline: day,
    voting_deadline: day,
    matching_at: day,
    dispatch_deadline: day,
    delivery_deadline: day,
  })
  .superRefine((form, context) => {
    const wrong = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    if (form.region === "some" && !form.allowed_states.length) wrong("allowed_states", "Choose at least one state.");
    if (form.max_participants < form.min_participants) wrong("max_participants", "This can't be lower than the fewest.");
    if (daysApart(form.join_deadline, form.voting_deadline) < 0) wrong("voting_deadline", "Voting can't close before joining does.");
    if (daysApart(form.voting_deadline, form.matching_at) < 1) wrong("matching_at", "Leave at least a day after voting closes, so people can leave.");
    if (daysApart(form.matching_at, form.dispatch_deadline) < 3) wrong("dispatch_deadline", "Give people at least 3 days after matching to buy and send.");
    if (daysApart(form.dispatch_deadline, form.delivery_deadline) < 4) wrong("delivery_deadline", "Allow at least 4 days for the post.");
  });

export type ExchangeForm = z.input<typeof exchangeSchema>;

/** A sensible schedule: ten days to gather people, then about three weeks to the last gift. */
export function newExchange(today = dayOf(new Date())): ExchangeForm {
  return {
    name: "", description: "", theme: "anything", cover_key: "parcels",
    visibility: "public", region: "all", allowed_states: [], min_participants: 5, max_participants: 30,
    budgets: [30000, 50000, 75000],
    join_deadline: addDays(today, 10),
    voting_deadline: addDays(today, 12),
    matching_at: addDays(today, 14),
    dispatch_deadline: addDays(today, 24),
    delivery_deadline: addDays(today, 33),
  };
}

export function formFrom(exchange: ExchangeDetail): ExchangeForm {
  const { name, description, theme, cover_key, visibility, allowed_states, min_participants, max_participants } = exchange;
  const days = Object.fromEntries(DATE_FIELDS.map((field) => [field, dayOf(exchange.dates[field])])) as Record<(typeof DATE_FIELDS)[number], string>;
  return {
    name, description, theme, cover_key, visibility, min_participants, max_participants,
    region: allowed_states ? "some" : "all",
    allowed_states: allowed_states ?? [],
    budgets: exchange.budgets_paise,
    ...days,
  };
}

export const datesOf = (form: ExchangeForm) =>
  Object.fromEntries(DATE_FIELDS.map((field) => [field, deadlineOn(form[field])])) as Record<(typeof DATE_FIELDS)[number], string>;

export const creationBody = (form: ExchangeForm) => ({
  name: form.name,
  description: form.description,
  theme: form.theme as Theme,
  cover_key: form.cover_key as CoverKey,
  visibility: form.visibility,
  allowed_states: form.region === "some" ? (form.allowed_states as StateCode[]) : null,
  min_participants: form.min_participants,
  max_participants: form.max_participants,
  budgets_paise: form.budgets,
  dates: datesOf(form),
});
