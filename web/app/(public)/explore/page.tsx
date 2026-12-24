import type { Metadata } from "next";
import { Suspense } from "react";
import { Explorer } from "@/components/exchange/explorer";
import { Loading } from "@/components/site/states";

export const metadata: Metadata = { title: "Explore exchanges" };

export default function ExplorePage() {
  return (
    <div className="shell pt-6">
      <h1>Find an exchange</h1>
      <Suspense fallback={<Loading what="exchanges" />}>
        <Explorer />
      </Suspense>
    </div>
  );
}
