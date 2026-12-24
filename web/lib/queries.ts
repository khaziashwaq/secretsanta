import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";
import type { Address, ExchangeCardData, Me } from "./catalog";

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: () => api<Me>("/users/me") });
export const addressesQuery = queryOptions({
  queryKey: ["addresses"],
  queryFn: () => api<Address[]>("/users/me/addresses"),
});
export const myExchangesQuery = queryOptions({
  queryKey: ["my-exchanges"],
  queryFn: () => api<ExchangeCardData[]>("/exchanges/mine"),
});
