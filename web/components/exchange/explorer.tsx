"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { api } from "@/lib/api";
import { keysOf, states, themes, type ExchangePage } from "@/lib/catalog";
import { formatPaise } from "@/lib/money";
import { ExchangeCard } from "./exchange-card";

const FILTERS = ["q", "theme", "state", "budget_max_paise", "sort"] as const;
const LIMITS = [30000, 50000, 75000, 100000];

/** Filters live in the address, so a search can be shared and Back works. */
export function Explorer() {
  const params = useSearchParams();
  const router = useRouter();
  const search = new URLSearchParams();
  for (const name of FILTERS) {
    const value = params.get(name);
    if (value) search.set(name, value);
  }
  const key = search.toString();
  const [text, setText] = useState(params.get("q") ?? "");

  const query = useInfiniteQuery({
    queryKey: ["exchanges", key],
    queryFn: ({ pageParam }) => {
      const page = new URLSearchParams(key);
      if (pageParam) page.set("cursor", pageParam);
      return api<ExchangePage>(`/exchanges?${page}`);
    },
    initialPageParam: "",
    getNextPageParam: (last) => last.next_cursor,
  });

  const set = (name: (typeof FILTERS)[number], value: string) => {
    const next = new URLSearchParams(key);
    if (value) next.set(name, value);
    else next.delete(name);
    router.replace(next.size ? `/explore?${next}` : "/explore", { scroll: false });
  };
  const clear = () => {
    setText("");
    router.replace("/explore", { scroll: false });
  };

  const found = query.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = search.size > 0 && key !== "sort=newest";

  return (
    <>
      <form
        role="search"
        className="mt-6 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]"
        onSubmit={(event) => {
          event.preventDefault();
          set("q", text.trim());
        }}
      >
        <div className="flex items-end gap-2 sm:max-lg:col-span-2">
          <div className="grow"><TextField label="Search" type="search" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} /></div>
          <Button type="submit" variant="secondary">Search</Button>
        </div>
        <SelectField label="Theme" value={params.get("theme") ?? ""} onChange={(e) => set("theme", e.target.value)}>
          <option value="">Any</option>
          {keysOf(themes).map((name) => <option key={name} value={name}>{themes[name]}</option>)}
        </SelectField>
        <SelectField label="Open to people in" value={params.get("state") ?? ""} onChange={(e) => set("state", e.target.value)}>
          <option value="">Any state</option>
          {keysOf(states).map((code) => <option key={code} value={code}>{states[code]}</option>)}
        </SelectField>
        <SelectField label="Has a budget of" value={params.get("budget_max_paise") ?? ""} onChange={(e) => set("budget_max_paise", e.target.value)}>
          <option value="">Any amount</option>
          {LIMITS.map((paise) => <option key={paise} value={paise}>{formatPaise(paise)} or less</option>)}
        </SelectField>
        <SelectField label="Show first" value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}>
          <option value="">Closing soonest</option>
          <option value="newest">Newest</option>
        </SelectField>
      </form>

      <h2 className="sr-only">Results</h2>
      <div className="mt-10">
        {query.isPending ? (
          <Loading what="exchanges" />
        ) : query.isError && !found.length ? (
          <LoadProblem error={query.error} retry={() => void query.refetch()} />
        ) : found.length ? (
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {found.map((exchange) => <ExchangeCard key={exchange.slug} exchange={exchange} />)}
          </ul>
        ) : (
          <div role="status" className="grid justify-items-start gap-4">
            <p className="text-lg">{filtered ? "Nothing matches. Clear the filters, or start your own exchange." : "No exchanges are open right now. You could start the first."}</p>
            <div className="flex flex-wrap gap-3">
              {filtered && <Button variant="secondary" onClick={clear}>Clear filters</Button>}
              <Button asChild><Link href="/exchanges/new">Create an exchange</Link></Button>
            </div>
          </div>
        )}
        {query.hasNextPage && (
          <Button variant="secondary" className="mt-8" busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            {query.isFetchingNextPage ? "Loading more" : "Show more"}
          </Button>
        )}
      </div>
    </>
  );
}
