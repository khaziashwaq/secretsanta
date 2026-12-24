/**
 * India Post's published retail tariff for Speed Post Parcel. GST is extra.
 * Check it against the source before each season; milestone 2 moves it to the API.
 */
export const speedPost = {
  source: "https://www.indiapost.gov.in/mailproducts/domesticservices/speedpostparceldomestic",
  effective: "1 August 2026",
  upTo500g: { withinState: 7600, otherStates: 9000 },
  upTo1kg: { withinState: 10100, otherStates: 14300 },
} as const;
