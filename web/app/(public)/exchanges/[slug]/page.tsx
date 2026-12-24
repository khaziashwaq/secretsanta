import type { Metadata } from "next";
import { Suspense } from "react";
import { ExchangeView } from "@/components/exchange/exchange-view";
import { Loading } from "@/components/site/states";

// Kept general: naming a private exchange here would reveal that it exists.
export const metadata: Metadata = { title: "Exchange", referrer: "no-referrer", robots: { index: false } };

export default function ExchangePage({ params }: PageProps<"/exchanges/[slug]">) {
  return (
    <div className="shell pt-2">
      <Suspense fallback={<Loading what="this exchange" />}>
        {params.then(({ slug }) => <ExchangeView key={slug} slug={slug} />)}
      </Suspense>
    </div>
  );
}
