import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";
import type { Address, Me } from "./catalog";

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: () => api<Me>("/users/me") });
export const addressesQuery = queryOptions({
  queryKey: ["addresses"],
  queryFn: () => api<Address[]>("/users/me/addresses"),
});
