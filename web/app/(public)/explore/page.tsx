import type { Metadata } from "next";
import Link from "next/link";
import { LaterSamples, OpenSamples } from "@/components/site/sample-exchanges";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Explore exchanges" };

export default function ExplorePage() {
  return (
    <div className="shell pt-6">
      <h1>Exchanges open soon</h1>
      <p className="mt-4 max-w-[60ch] text-lg">
        You can&apos;t join one just yet. Sign up now, add your address and interests, and you&apos;ll be ready when they
        do. The ones below are samples.
      </p>
      <Button asChild className="mt-6"><Link href="/register">Sign up</Link></Button>
      <h2 className="sr-only">Sample exchanges</h2>
      <div className="mt-12 grid gap-4">
        <OpenSamples />
        <LaterSamples />
      </div>
    </div>
  );
}
