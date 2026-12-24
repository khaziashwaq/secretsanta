"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { ExchangeDetail } from "./catalog";
import { useInvite } from "./use-invite";
import { useSession } from "./use-session";

export const exchangeKey = (slug: string) => ["exchange", slug];

/** One exchange, as the person looking at it is allowed to see it. */
export function useExchange(slug: string) {
  const { status } = useSession();
  const invite = useInvite(slug);
  const queries = useQueryClient();
  const headers: Record<string, string> = invite ? { "X-Invite": invite } : {};
  const query = useQuery({
    queryKey: [...exchangeKey(slug), status, invite],
    queryFn: () => api<ExchangeDetail>(`/exchanges/${encodeURIComponent(slug)}`, { headers }),
    // Wait to learn who this is, or a member would first be shown the visitor's page.
    enabled: status !== "loading" && invite !== undefined,
    // Live vote counts. This pauses by itself while the tab is hidden.
    refetchInterval: ({ state }) => (state.data && ["open", "voting"].includes(state.data.status) ? 10_000 : false),
  });

  const send = async <T,>(path: string, method = "POST", body?: unknown) =>
    api<T>(`/exchanges/${encodeURIComponent(slug)}${path}`, { method, body, headers });
  const show = (exchange: ExchangeDetail) => {
    queries.setQueryData([...exchangeKey(slug), status, invite], exchange);
    void queries.invalidateQueries({ queryKey: ["my-exchanges"] });
  };
  return { query, send, show };
}
