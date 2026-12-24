import Link from "next/link";
import { Cover } from "@/components/brand/covers";
import type { ExchangeCardData } from "@/lib/catalog";
import { formatDay } from "@/lib/dates";
import { budgetList, placeOf } from "@/lib/exchange";
import { cn } from "@/lib/utils";

export function ExchangeCard({ exchange, className }: { exchange: ExchangeCardData; className?: string }) {
  const full = exchange.member_count >= exchange.max_participants;
  return (
    <li className={cn("relative flex flex-col overflow-hidden rounded-2xl border border-line bg-paper", className)}>
      <Cover name={exchange.cover_key} className="h-32 w-full shrink-0" />
      <div className="grid gap-1.5 p-5">
        <h3 className="break-words">
          {/* The link covers the whole card. */}
          <Link href={`/exchanges/${exchange.slug}`} className="underline-offset-4 after:absolute after:inset-0 after:rounded-2xl hover:underline">
            {exchange.name}
          </Link>
        </h3>
        {exchange.description && <p className="line-clamp-2 break-words">{exchange.description}</p>}
        <p className="text-base text-mute">
          {exchange.member_count} of {exchange.max_participants} people{full && ", full"}. Vote on {budgetList(exchange.budgets_paise)}.
        </p>
        <p className="text-base text-mute">{placeOf(exchange.allowed_states)}. Join by {formatDay(exchange.dates.join_deadline)}.</p>
      </div>
    </li>
  );
}
