"use client";

import { useEffect, useSyncExternalStore } from "react";

const keyOf = (slug: string) => `invite:${slug}`;

const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

/**
 * The invitation after '#' in a private exchange's link, remembered so it survives signing up.
 * undefined until the browser has taken over the page.
 */
export function useInvite(slug: string): string | null | undefined {
  const invite = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.hash.slice(1)).get("invite") ?? localStorage.getItem(keyOf(slug)),
    () => undefined,
  );
  useEffect(() => {
    if (invite) localStorage.setItem(keyOf(slug), invite);
  }, [invite, slug]);
  return invite;
}

export const inviteLink = (slug: string, token?: string | null) =>
  `${window.location.origin}/exchanges/${slug}${token ? `#invite=${token}` : ""}`;
