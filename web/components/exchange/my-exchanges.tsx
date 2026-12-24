"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { messageOf } from "@/lib/api";
import { standing } from "@/lib/exchange";
import { myExchangesQuery } from "@/lib/queries";

export function MyExchanges() {
  const mine = useQuery(myExchangesQuery);
  return (
    <section className="mt-12">
      <h2>Your exchanges</h2>
      {mine.isPending && <p className="mt-3 text-mute">Loading your exchanges</p>}
      {mine.isError && (
        <div role="alert" className="mt-3 grid justify-items-start gap-3">
          <p>{messageOf(mine.error)}</p>
          <Button variant="secondary" onClick={() => void mine.refetch()}>Try again</Button>
        </div>
      )}
      {mine.data?.length === 0 && <p className="mt-3 text-lg">You haven&apos;t joined one yet.</p>}
      {!!mine.data?.length && (
        <ul className="mt-5 border-t border-line">
          {mine.data.map((exchange) => (
            <li key={exchange.slug} className="border-b border-line py-4">
              <h3 className="break-words">
                <Link href={`/exchanges/${exchange.slug}`} className="underline underline-offset-4">{exchange.name}</Link>
              </h3>
              <p className="mt-1 text-mute">{standing(exchange)}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild><Link href="/explore">Explore exchanges</Link></Button>
        <Button asChild variant="secondary"><Link href="/exchanges/new">Create an exchange</Link></Button>
      </div>
    </section>
  );
}
