import "server-only";
import { cacheLife } from "next/cache";
import type { BoxMap, ExchangeCardData, ExchangePage } from "./catalog";

const MONTH = 30 * 86_400;

/**
 * Public facts for the landing page. Served from the cache and refreshed behind the scenes,
 * so a visitor never waits for a sleeping API. null means there has never been an answer.
 */
async function fromApi<T>(path: string): Promise<T | null> {
  "use cache";
  try {
    const origin = process.env.API_ORIGIN ?? "http://localhost:8000";
    // The free server can take a minute to wake, and nobody is waiting for this.
    const response = await fetch(`${origin}/api/v1${path}`, { signal: AbortSignal.timeout(45_000) });
    if (!response.ok) throw new Error(`API answered ${response.status}`);
    const found: T = await response.json();
    cacheLife({ stale: 300, revalidate: 300, expire: MONTH });
    return found;
  } catch (error) {
    // On the live site a failed refresh keeps the last good page. A build has none to fall back on.
    if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") throw error;
    cacheLife({ stale: 300, revalidate: 60, expire: MONTH });
    return null;
  }
}

export const openExchanges = async (): Promise<ExchangeCardData[] | null> => (await fromApi<ExchangePage>("/exchanges?limit=5"))?.items ?? null;
export const boxMap = () => fromApi<BoxMap>("/boxes/map");
