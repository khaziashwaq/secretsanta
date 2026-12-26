"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect } from "react";
import { ReportButton } from "@/components/account/report";
import { Avatar } from "@/components/brand/avatar";
import { Cover } from "@/components/brand/covers";
import { PriceBreakdown } from "@/components/money/price-breakdown";
import { LoadProblem, Loading } from "@/components/site/states";
import { ApiError, api } from "@/lib/api";
import { states, themes, type ExchangeDetail, type Member } from "@/lib/catalog";
import { formatDay, formatMoment } from "@/lib/dates";
import { placeOf, postageOf, standing } from "@/lib/exchange";
import { forgetReturnPath } from "@/lib/return-path";
import { useExchange } from "@/lib/use-exchange";
import { cn } from "@/lib/utils";
import { BudgetVote } from "./budget-vote";
import { CreatorTools } from "./creator-tools";
import { JoinPanel } from "./join-panel";
import { MembershipPanel } from "./membership-panel";

export function ExchangeView({ slug }: { slug: string }) {
  const { query, send, show } = useExchange(slug);
  const isMember = query.data?.viewer.is_member;
  useEffect(() => {
    if (isMember) forgetReturnPath(`/exchanges/${slug}`);
  }, [isMember, slug]);

  if (query.isPending) return <Loading what="this exchange" />;
  if (query.error instanceof ApiError && query.error.status === 404)
    return (
      <div className="max-w-3xl pt-4">
        <h1>We couldn&apos;t find that exchange</h1>
        <p className="mt-4 text-lg">If someone invited you, check that you have the whole link, or ask them for a new one.</p>
        <p className="mt-4"><Link href="/explore" className="underline underline-offset-4">Find another exchange</Link></p>
      </div>
    );
  if (!query.data) return <LoadProblem error={query.error} retry={() => void query.refetch()} />;

  const exchange = query.data;
  const { viewer } = exchange;
  const active = ["open", "voting", "review"].includes(exchange.status);
  return (
    <article>
      <Cover name={exchange.cover_key} className="h-36 w-full rounded-2xl sm:h-52" />
      <div className="mt-7 grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0">
          <h1 className="break-words">{exchange.name}</h1>
          <p className="mt-3 text-lg font-semibold text-forest">{standing(exchange)}</p>
          {exchange.description && <p className="mt-3 max-w-[62ch] text-lg break-words">{exchange.description}</p>}
          <dl className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            <Fact name="People">
              {exchange.member_count} of {exchange.max_participants}
              {exchange.member_count < exchange.min_participants && active && `. Needs at least ${exchange.min_participants}`}
            </Fact>
            <Fact name="Theme">{themes[exchange.theme]}</Fact>
            <Fact name="Open to">{placeOf(exchange.allowed_states)}</Fact>
            <Fact name="Created by">
              {exchange.creator ? (
                <Link href={`/people/${exchange.creator.username}`} className="underline underline-offset-4">{exchange.creator.display_name}</Link>
              ) : (
                "Someone who has left"
              )}
            </Fact>
          </dl>
        </div>
        <aside className="grid content-start gap-6 lg:row-span-2">
          {viewer.is_member ? (
            <MembershipPanel exchange={exchange} send={send} show={show} />
          ) : (
            <JoinPanel exchange={exchange} send={send} show={show} />
          )}
          {viewer.is_creator && active && <CreatorTools exchange={exchange} send={send} show={show} />}
        </aside>
        <div className="grid min-w-0 content-start gap-12">
          {exchange.status !== "cancelled" && (
            <>
              <BudgetVote exchange={exchange} send={send} show={show} />
              <Cost exchange={exchange} />
              <Timeline exchange={exchange} />
            </>
          )}
          {viewer.is_member && <Members slug={slug} count={exchange.member_count} />}
          {!viewer.is_creator && <div><ReportButton about={{ exchange_slug: slug }}>Report this exchange</ReportButton></div>}
        </div>
      </div>
    </article>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-mute">{name}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}

function Cost({ exchange }: { exchange: ExchangeDetail }) {
  const { budgets_paise: budgets, winning_amount_paise: winner, postage } = exchange;
  return (
    <section>
      <h2>What you&apos;d spend</h2>
      <div className="mt-4 max-w-xl">
        <PriceBreakdown
          estimated
          giftBudget={winner ?? { from: budgets[0], to: budgets[budgets.length - 1] }}
          shipping={postageOf(postage)}
          priceKind={postage.price_kind}
          tax={postage.tax_paise}
          platformFee={0}
          footnote={
            <>
              Postage is for a parcel up to {postage.max_weight_grams} g, from the{" "}
              <a href={postage.source_url} className="underline underline-offset-3">{postage.source_name} tariff</a> of{" "}
              {formatDay(postage.effective_from)} {postage.effective_from.slice(0, 4)}. GST is extra, and a heavier parcel costs more. You pay at the counter, not to us.
            </>
          }
        />
      </div>
    </section>
  );
}

function Timeline({ exchange }: { exchange: ExchangeDetail }) {
  const { dates, status } = exchange;
  const steps = [
    ["Joining closes", formatMoment(dates.join_deadline)],
    ["Voting closes", formatMoment(dates.voting_deadline), "Then pack your box and add its photo."],
    ["Everyone is matched", formatMoment(dates.matching_at), "Only packed boxes are matched. You can leave freely until then."],
    ["Post your box by", formatDay(dates.dispatch_deadline)],
    ["Boxes should arrive by", formatDay(dates.delivery_deadline)],
  ];
  const reached = { open: 0, voting: 1, review: 2, matched: 3, completed: 5, cancelled: 0 }[status];
  return (
    <section>
      <h2>Dates</h2>
      <ol className="mt-4">
        {steps.map(([name, when, note], i) => (
          <li key={name} aria-current={i === reached ? "step" : undefined} className="relative flex gap-4 pb-5 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className="absolute top-5 bottom-0 left-[0.6875rem] w-0.5 -translate-x-1/2 bg-line" />}
            <span
              aria-hidden
              className={cn("relative mt-1 ml-1 size-3.5 shrink-0 rounded-full border-2 border-forest", i < reached ? "bg-forest" : "bg-cream", i === reached && "bg-gold")}
            />
            <div>
              <p className={cn(i === reached && "font-semibold")}>{name} <strong className="whitespace-nowrap">{when}</strong></p>
              {note && <p className="text-base text-mute">{note}</p>}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-base text-mute">All times are India time.</p>
    </section>
  );
}

function Members({ slug, count }: { slug: string; count: number }) {
  const query = useQuery({
    queryKey: ["exchange-members", slug, count],
    queryFn: () => api<Member[]>(`/exchanges/${encodeURIComponent(slug)}/members`),
  });
  return (
    <section>
      <h2>Who&apos;s in</h2>
      {query.isError && <LoadProblem error={query.error} retry={() => void query.refetch()} />}
      <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {query.data?.map((member) => (
          <li key={member.username} className="flex min-w-0 items-center gap-3">
            <Avatar name={member.avatar_key} className="size-11 shrink-0" />
            <div className="min-w-0">
              <Link href={`/people/${member.username}`} className="font-semibold break-words underline-offset-4 hover:underline">{member.display_name}</Link>
              <p className="text-base break-words text-mute">{[member.city, member.state_code && states[member.state_code]].filter(Boolean).join(", ")}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
