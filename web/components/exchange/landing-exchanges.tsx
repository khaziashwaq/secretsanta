import Link from "next/link";
import { SampleExchanges } from "@/components/site/sample-exchanges";
import { openExchanges } from "@/lib/open-exchanges";
import { ExchangeCard } from "./exchange-card";

/** Real exchanges when there are some. Otherwise ideas, clearly labelled, never a mix of both. */
export async function LandingExchanges() {
  const exchanges = await openExchanges();
  if (!exchanges?.length)
    return (
      <div>
        <h2>Start one of these</h2>
        <p className="mt-2 mb-6 max-w-[62ch] text-mute">
          {exchanges ? "Nothing is open to join just yet, so you could be first. Here are some ideas." : "A few ideas for an exchange."}{" "}
          <Link href="/exchanges/new" className="underline">Create an exchange</Link>
        </p>
        <SampleExchanges />
      </div>
    );
  const [soon, later] = [exchanges.slice(0, 3), exchanges.slice(3)];
  return (
    <>
      <div>
        <h2 className="mb-6">Joining closes soonest</h2>
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {soon.map((exchange) => <ExchangeCard key={exchange.slug} exchange={exchange} />)}
        </ul>
      </div>
      {later.length > 0 && (
        <div>
          <h2 className="mb-6">Coming up later</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {later.map((exchange) => <ExchangeCard key={exchange.slug} exchange={exchange} />)}
          </ul>
        </div>
      )}
      <p><Link href="/explore" className="font-semibold underline underline-offset-4">See all open exchanges</Link></p>
    </>
  );
}
