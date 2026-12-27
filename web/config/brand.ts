/** Everything that changes if the product is renamed. Colours live in app/globals.css. */
export const brand = {
  name: "City in a Box",
  tagline: "Swap a box of your city with a stranger",
  description:
    "Pack a small box of the place you live and post it to a stranger. A box from their city comes to you.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@example.com",
  termsVersion: "2026-12",
} as const;

/** The product for mail club owners. A working name: not yet checked for trademarks or domains. The API's copy is in clubs/mail.py. */
export const clubBrand = {
  name: "Postday",
  tagline: "Run your mail club from one place",
  description: "One page that never goes stale, a posting list that makes itself, and a month of posts from your own photos.",
  /** The API's copy of this limit is FREE_MEMBERS in clubs/service.py. */
  freeMembers: 10,
  planPrice: "₹299 a month",
} as const;
