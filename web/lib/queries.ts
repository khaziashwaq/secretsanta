import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";
import type { Address, AdminOverview, ExchangeCardData, Me, News, Person, Wishlist } from "./catalog";

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: () => api<Me>("/users/me") });
export const addressesQuery = queryOptions({
  queryKey: ["addresses"],
  queryFn: () => api<Address[]>("/users/me/addresses"),
});
export const myExchangesQuery = queryOptions({
  queryKey: ["my-exchanges"],
  queryFn: () => api<ExchangeCardData[]>("/exchanges/mine"),
});
export const wishlistQuery = queryOptions({ queryKey: ["wishlist"], queryFn: () => api<Wishlist>("/users/me/wishlist") });
export const newsQuery = queryOptions({ queryKey: ["news"], queryFn: () => api<News[]>("/notifications") });
export const blocksQuery = queryOptions({ queryKey: ["blocks"], queryFn: () => api<Person[]>("/users/me/blocks") });
export const adminQuery = queryOptions({ queryKey: ["admin"], queryFn: () => api<AdminOverview>("/admin/overview") });
