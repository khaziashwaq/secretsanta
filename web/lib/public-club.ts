import "server-only";
import { cache } from "react";
import type { PublicClub } from "./club";

/** Always asked for afresh, because the point of this page is that it's never out of date. null means no such club. */
export const publicClub = cache(async (slug: string): Promise<PublicClub | null> => {
  const origin = process.env.API_ORIGIN ?? "http://localhost:8000";
  const response = await fetch(`${origin}/api/v1/clubs/${encodeURIComponent(slug)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(75_000), // the free server can take a minute to wake
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API answered ${response.status}`);
  return response.json();
});
