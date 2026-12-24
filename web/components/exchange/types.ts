import type { ExchangeDetail } from "@/lib/catalog";

/** What each part of the exchange page needs in order to act on it. */
export type PanelProps = {
  exchange: ExchangeDetail;
  send: <T>(path: string, method?: string, body?: unknown) => Promise<T>;
  show: (exchange: ExchangeDetail) => void;
};
