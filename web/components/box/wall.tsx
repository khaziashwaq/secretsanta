"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import type { WallBox, WallPage } from "@/lib/catalog";
import { GuessBox } from "./guess-box";

export function Wall() {
  const query = useInfiniteQuery({
    queryKey: ["wall"],
    queryFn: ({ pageParam }) => api<WallPage>(`/boxes${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.next_cursor,
  });
  if (query.isPending) return <Loading what="boxes" />;
  const boxes = query.data?.pages.flatMap((page) => page.items) ?? [];
  if (query.isError && !boxes.length) return <LoadProblem error={query.error} retry={() => void query.refetch()} />;
  if (!boxes.length)
    return (
      <div className="grid justify-items-start gap-4">
        <p className="max-w-[56ch] text-lg">No box has arrived yet. When the first ones do, you&apos;ll see what was inside and guess the state. Yours could be one of them.</p>
        <Button asChild><Link href="/explore">Find an exchange to join</Link></Button>
      </div>
    );
  return (
    <>
      <ul className="grid items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
        {boxes.map((box) => <li key={box.id}><GuessBox box={box} /></li>)}
      </ul>
      {query.hasNextPage && (
        <Button variant="secondary" className="mt-8" busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? "Loading more" : "Show more"}
        </Button>
      )}
    </>
  );
}

export function OneBox({ id }: { id: string }) {
  const query = useQuery({ queryKey: ["wall-box", id], queryFn: () => api<WallBox>(`/boxes/${encodeURIComponent(id)}`) });
  if (query.isPending) return <Loading what="this box" />;
  if (query.error instanceof ApiError && [404, 422].includes(query.error.status))
    return <><h1>We couldn&apos;t find that box</h1><p className="mt-4 text-lg">It may have been taken down. <Link href="/boxes" className="underline underline-offset-4">See other boxes</Link></p></>;
  if (query.isError) return <LoadProblem error={query.error} retry={() => void query.refetch()} />;
  return (
    <>
      <GuessBox box={query.data} alone />
      <p className="mt-10 text-lg">
        A stranger packed this and posted it to someone they&apos;d never met.{" "}
        <Link href="/city" className="font-semibold underline underline-offset-4">Send a box of your own city</Link>, or{" "}
        <Link href="/boxes" className="underline underline-offset-4">guess another one</Link>.
      </p>
    </>
  );
}
