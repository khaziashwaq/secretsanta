import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";
import type { components } from "./api-types";

type Schemas = components["schemas"];
export type PublicClub = Schemas["PublicClub"];
export type PublicBox = Schemas["PublicBox"];
export type MyClub = Schemas["MyClub"];
export type MyBox = Schemas["MyBox"];
export type ClubMember = Schemas["ClubMemberOut"];
export type Posting = Schemas["Posting"];
export type PostingRow = Schemas["PostingRow"];
export type Membership = Schemas["Membership"];
export type ContentKit = Schemas["ContentKit"];
export type PlannedPost = Schemas["PlannedPost"];
export type ClubColor = PublicClub["color"];
export type ParcelAction = Schemas["ParcelsIn"]["action"];

/** Ink colours for a club's page and pictures. White text is readable on every `deep`. */
export const clubColors: Record<ClubColor, { name: string; deep: string; soft: string }> = {
  forest: { name: "Forest", deep: "#1c4b36", soft: "#e3ebdd" },
  berry: { name: "Berry", deep: "#8f2d3a", soft: "#f6e0dd" },
  gold: { name: "Turmeric", deep: "#85560a", soft: "#f8e8c4" },
  ink: { name: "Ink", deep: "#263c63", soft: "#dfe6f1" },
  plum: { name: "Plum", deep: "#5b2a4e", soft: "#efe0ea" },
};

// Members join, pause and report lost mail while the owner has the site open, so each page asks again when it opens.
const fresh = { staleTime: 0 };

export const myClubQuery = queryOptions({ ...fresh, queryKey: ["my-club"], queryFn: () => api<MyClub | null>("/my-club") });
export const myBoxesQuery = queryOptions({ ...fresh, queryKey: ["my-club", "boxes"], queryFn: () => api<MyBox[]>("/my-club/boxes") });
export const myBoxQuery = (id: string) =>
  queryOptions({ ...fresh, queryKey: ["my-club", "boxes", id], queryFn: () => api<MyBox>(`/my-club/boxes/${id}`) });
export const postingQuery = (id: string) =>
  queryOptions({ ...fresh, queryKey: ["my-club", "posting", id], queryFn: () => api<Posting>(`/my-club/boxes/${id}/posting`) });
export const kitQuery = (id: string) =>
  queryOptions({ ...fresh, queryKey: ["my-club", "kit", id], queryFn: () => api<ContentKit>(`/my-club/boxes/${id}/content`) });
export const clubMembersQuery = queryOptions({
  ...fresh,
  queryKey: ["my-club", "members"],
  queryFn: () => api<ClubMember[]>("/my-club/members"),
});

/** "Enchanted Post!" becomes "enchanted-post". */
export const slugFrom = (name: string) =>
  name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30).replace(/^-+|-+$/g, "");

/** "399.50" becomes 39950, without going through a rounding error. */
export function paiseFrom(rupees: string): number {
  const [whole, part = ""] = rupees.trim().split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
export const rupeesFrom = (paise: number) => (paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100));

/** One thing per line. */
export const linesOf = (text: string) => text.split("\n").map((line) => line.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);
