"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDay } from "@/lib/dates";
import { newsQuery } from "@/lib/queries";

const FIRST = 3;

/** What has happened in this member's exchanges. Seeing it here marks it as read for next time. */
export function News() {
  const news = useQuery(newsQuery);
  const [all, setAll] = useState(false);
  const newest = news.data?.find((item) => !item.is_read)?.created_at;
  useEffect(() => {
    // If this fails, the news is simply marked as new again next time.
    if (newest) void api("/notifications/read", { method: "POST", body: { until: newest } }).catch(() => undefined);
  }, [newest]);

  if (!news.data?.length) return null;
  return (
    <section className="mt-10">
      <h2>What&apos;s new</h2>
      <ul className="mt-4 grid gap-3">
        {news.data.slice(0, all ? undefined : FIRST).map((item) => (
          <li key={item.id} className="rounded-sm border-l-4 border-kraft bg-paper px-5 py-4">
            <h3 className="break-words">
              {item.title}
              {!item.is_read && <span className="ml-2 inline-block rounded bg-gold-soft px-2 text-base text-gold-ink">New</span>}
            </h3>
            <p className="mt-1 break-words">{item.text}</p>
            <p className="mt-1 flex flex-wrap justify-between gap-x-4">
              <Link href={item.path as Route} className="font-semibold text-forest underline underline-offset-4">{item.link_text}</Link>
              <span className="text-mute">{formatDay(item.created_at)}</span>
            </p>
          </li>
        ))}
      </ul>
      {news.data.length > FIRST && !all && <Button variant="quiet" className="mt-2 -ml-2" onClick={() => setAll(true)}>Show older news</Button>}
    </section>
  );
}
