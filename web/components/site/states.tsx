"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { messageOf } from "@/lib/api";

/** Waiting for the API. After two seconds, explain why: the free server sleeps when nobody is around. */
export function Loading({ what }: { what: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" className="grid gap-3 py-4">
      <span className={slow ? "text-lg" : "sr-only"}>
        {slow ? "Waking things up. This can take a minute." : `Loading ${what}`}
      </span>
      <span aria-hidden className="grid animate-pulse gap-3">
        <span className="h-9 w-3/5 rounded bg-line" />
        <span className="h-5 w-4/5 rounded bg-line" />
        <span className="h-5 w-2/3 rounded bg-line" />
      </span>
    </div>
  );
}

export function LoadProblem({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="grid justify-items-start gap-4 py-4">
      <h2>This didn&apos;t load</h2>
      <p className="text-lg">{messageOf(error)}</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
