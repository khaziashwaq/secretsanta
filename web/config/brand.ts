/** Everything that changes if the product is renamed. Colours live in app/globals.css. */
export const brand = {
  name: "City in a Box",
  tagline: "Swap a box of your city with a stranger",
  description:
    "Pack a small box of the place you live and post it to a stranger. A box from their city comes to you.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@example.com",
  termsVersion: "2026-12",
} as const;
