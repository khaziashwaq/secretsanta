import Link from "next/link";
import { LaterSamples, OpenSamples } from "@/components/site/sample-exchanges";
import { openExchanges } from "@/lib/open-exchanges";
import { ExchangeCard } from "./exchange-card";

/** Real exchanges when there are some. Otherwise samples, clearly labelled, never a mix of both. */
export async function LandingExchanges() {
  const exchanges = await openExchanges();
  if (!exchanges?.length)
    return (
      <>
        <div>
          <h2>Exchanges you could join</h2>
          <p className="mt-2 mb-6 max-w-[62ch] text-mute">
            These are samples, to show the kind of thing we have in mind.
            {exchanges && <> <Link href="/exchanges/new" className="underline">Create the first real one</Link>.</>}
          </p>
          <OpenSamples />
        </div>
        <div>
          <h2>More ideas</h2>
          <p className="mt-2 mb-6 text-mute">Also samples.</p>
          <LaterSamples />
        </div>
      </>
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
