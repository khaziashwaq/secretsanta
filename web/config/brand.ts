/** Everything that changes if the product is renamed. Colours live in app/globals.css. */
export const brand = {
  name: "Secretly",
  tagline: "Secret Santa for complete strangers",
  description:
    "Join strangers across India, exchange gifts, and make someone's day. See the postage before you pay it.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@example.com",
  termsVersion: "2026-12",
} as const;
