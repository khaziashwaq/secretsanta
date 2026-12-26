import type { components } from "./api-types";

type Schemas = components["schemas"];
export type Me = Schemas["Me"];
export type PublicProfile = Schemas["Profile"];
export type Address = Schemas["AddressOut"];
export type ExchangeCardData = Schemas["ExchangeCard"];
export type ExchangeDetail = Schemas["ExchangeDetail"];
export type ExchangePage = Schemas["ExchangePage"];
export type Budgeting = Schemas["Budgeting"];
export type Member = Schemas["MemberOut"];
export type PostageEstimate = Schemas["PostageEstimate"];
export type Wishlist = Schemas["WishlistOut"];
export type Assignment = Schemas["AssignmentOut"];
export type AssignmentKind = "primary" | "backup";
export type Carrier = NonNullable<Assignment["shipment"]>["carrier"];
export type FullAddress = Schemas["FullAddress"];
export type AdminOverview = Schemas["Overview"];
export type News = Schemas["NotificationOut"];
export type Person = Schemas["Person"];
export type WallBox = Schemas["WallBox"];
export type WallPage = Schemas["WallPage"];
export type BoxAnswer = Schemas["Answer"];
export type BoxMap = Schemas["BoxMap"];
export type Theme = ExchangeCardData["theme"];
export type CoverKey = ExchangeCardData["cover_key"];
export type AvatarKey = Me["avatar_key"];
export type GiftCategory = Me["liked_categories"][number];
export type Interest = Me["interests"][number];
export type StateCode = Address["state_code"];

// Each record must name every key the API accepts, so a new choice there fails the build here.
export const avatars: Record<AvatarKey, string> = {
  parcel: "Parcel", kite: "Kite", chai: "Chai", marigold: "Marigold",
  book: "Book", lamp: "Lamp", mango: "Mango", peacock: "Peacock",
};

export const themes: Record<Theme, string> = {
  anything: "Anything from your city", under_50: "Nothing over ₹50", childhood: "Your childhood", smells_good: "Things that smell good",
  one_street: "All from one street", snacks: "Sealed snacks", handmade: "Handmade nearby", festive: "Festive",
};

export const coverNames: Record<CoverKey, string> = {
  parcels: "Parcels", books: "Books", coffee: "Coffee", stationery: "Stationery",
  strangers: "Two strangers", sweets: "Sweets", plants: "Plants", handmade: "Yarn",
};

export const giftCategories: Record<GiftCategory, string> = {
  books: "Books", stationery: "Stationery", coffee_tea: "Coffee and tea", snacks: "Snacks", plants: "Plants",
  handmade: "Handmade", home_decor: "Home decor", games_puzzles: "Games and puzzles", art_craft: "Art supplies",
  accessories: "Accessories", self_care: "Self care", music: "Music", kitchen: "Kitchen", tech_accessories: "Tech accessories",
};

export const interests: Record<Interest, string> = {
  reading: "Reading", cooking: "Cooking", travel: "Travel", cricket: "Cricket", football: "Football", fitness: "Fitness",
  music: "Music", films: "Films", gaming: "Gaming", gardening: "Gardening", photography: "Photography", art: "Art",
  writing: "Writing", history: "History", science: "Science", pets: "Pets", yoga: "Yoga", dance: "Dance",
  craft: "Craft", board_games: "Board games",
};

export const states: Record<StateCode, string> = {
  AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar",
  CH: "Chandigarh", CG: "Chhattisgarh", DH: "Dadra and Nagar Haveli and Daman and Diu", DL: "Delhi", GA: "Goa",
  GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh", JK: "Jammu and Kashmir", JH: "Jharkhand", KA: "Karnataka",
  KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MP: "Madhya Pradesh", MH: "Maharashtra", MN: "Manipur",
  ML: "Meghalaya", MZ: "Mizoram", NL: "Nagaland", OD: "Odisha", PY: "Puducherry", PB: "Punjab", RJ: "Rajasthan",
  SK: "Sikkim", TN: "Tamil Nadu", TS: "Telangana", TR: "Tripura", UP: "Uttar Pradesh", UK: "Uttarakhand", WB: "West Bengal",
};

export const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[];

/** Where each courier shows a parcel's progress. India Post and the rest ask for the number on their own page. */
export const carriers: Record<Carrier, { name: string; track?: string }> = {
  india_post: { name: "India Post", track: "https://www.indiapost.gov.in" },
  dtdc: { name: "DTDC", track: "https://www.dtdc.in" },
  delhivery: { name: "Delhivery", track: "https://www.delhivery.com" },
  blue_dart: { name: "Blue Dart", track: "https://www.bluedart.com" },
  other: { name: "Another courier" },
};
