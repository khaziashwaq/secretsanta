"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HiddenName, LabelLine, Parcel } from "@/components/brand/parcel";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { ApiError, api, messageOf } from "@/lib/api";
import { giftCategories, interests, states, type Assignment, type AssignmentKind, type ExchangeDetail } from "@/lib/catalog";
import { hostOf } from "@/lib/exchange";
import { exchangeKey, useExchange } from "@/lib/use-exchange";
import { SendGift } from "./send-gift";

export function AssignmentView({ slug, kind }: { slug: string; kind: AssignmentKind }) {
  const url = `/exchanges/${encodeURIComponent(slug)}/my-assignment`;
  const queries = useQueryClient();
  const key = ["assignment", slug, kind];
  const { query: exchange } = useExchange(slug);
  // Always asked afresh: a repair can change who this is for.
  const assignment = useQuery({ queryKey: key, queryFn: () => api<Assignment>(`${url}?kind=${kind}`), staleTime: 0 });
  // While the paper is swinging back, nothing else on the page may give the name away.
  const [unwrapping, setUnwrapping] = useState(false);
  const open = useMutation({
    mutationFn: () => api<Assignment>(`${url}/open?kind=${kind}`, { method: "POST" }),
    onSuccess: (next) => {
      setUnwrapping(true);
      queries.setQueryData(key, next);
      void queries.invalidateQueries({ queryKey: exchangeKey(slug) });
    },
  });
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (open.isSuccess && !unwrapping) heading.current?.focus({ preventScroll: true });
  }, [open.isSuccess, unwrapping]);

  if (exchange.isPending || assignment.isPending) return <Loading what="your label" />;
  if (assignment.error instanceof ApiError && [403, 404].includes(assignment.error.status))
    return (
      <>
        <h1>There&apos;s nobody to send to yet</h1>
        <p className="mt-4 text-lg">You&apos;ll find out who your box is for once everyone in the exchange has packed and been matched.</p>
        <p className="mt-4"><Link href={`/exchanges/${slug}`} className="underline underline-offset-4">Go to the exchange</Link></p>
      </>
    );
  if (!exchange.data) return <LoadProblem error={exchange.error} retry={() => void exchange.refetch()} />;
  if (!assignment.data) return <LoadProblem error={assignment.error} retry={() => void assignment.refetch()} />;

  const { opened, recipient, destination } = assignment.data;
  const shown = opened && !unwrapping;
  return (
    <>
      <p><Link href={`/exchanges/${slug}`} className="break-words underline underline-offset-4">{exchange.data.name}</Link></p>
      <h1 ref={heading} tabIndex={-1} className="mt-2 break-words outline-none">
        {shown ? `Your box is for ${recipient.display_name}` : kind === "backup" ? "Someone needs a backup sender" : "Your box has somewhere to go"}
      </h1>
      <div className="relative mt-8 max-w-xl overflow-hidden pb-6 [perspective:1100px]">
        <Parcel>
          <dl className="grid min-h-40 content-center gap-5">
            <LabelLine name="To">
              {opened ? (
                <span className="break-words">{recipient.display_name}{destination && <><br /><span className="font-normal">{destination.city}, {states[destination.state_code]}</span></>}</span>
              ) : (
                "Open it to find out"
              )}
            </LabelLine>
            <LabelLine name="From"><HiddenName /></LabelLine>
          </dl>
        </Parcel>
        <AnimatePresence initial={false} onExitComplete={() => setUnwrapping(false)}>{!opened && <Wrapping key="wrapping" />}</AnimatePresence>
      </div>
      {shown ? (
        <Details key={recipient.username} exchange={exchange.data}
          assignment={assignment.data}
          kind={kind}
          onSent={(next) => {
            queries.setQueryData(key, next);
            void queries.invalidateQueries({ queryKey: exchangeKey(slug) });
          }}
        />
      ) : (
        <div className="mt-4 grid max-w-xl justify-items-start gap-4">
          <p className="text-lg">{kind === "backup" && "Their first sender didn't come through. "}Under the paper is the name of the person who gets your city. They won&apos;t know it&apos;s from you.</p>
          {open.isError && <Notice tone="problem" live>{messageOf(open.error)}</Notice>}
          <Button busy={open.isPending || unwrapping} onClick={() => open.mutate()}>{open.isPending || unwrapping ? "Opening" : "Open the label"}</Button>
        </div>
      )}
    </>
  );
}

/** Two sheets of brown paper over the label. When it is opened they swing back like doors. */
function Wrapping() {
  const swing = { duration: 0.9, ease: [0.6, 0, 0.2, 1] as const, delay: 0.25 };
  return (
    <motion.div aria-hidden className="absolute inset-x-0 top-0 bottom-6" exit={{ opacity: 0 }} transition={{ duration: 0.2, delay: 1.05 }}>
      <motion.div className="absolute inset-y-0 left-0 w-1/2 origin-left rounded-l-md bg-kraft shadow-[inset_-14px_0_18px_-16px_var(--color-kraft-deep)]" exit={{ rotateY: -112 }} transition={swing} />
      <motion.div className="absolute inset-y-0 right-0 w-1/2 origin-right rounded-r-md bg-kraft shadow-[inset_14px_0_18px_-16px_var(--color-kraft-deep)]" exit={{ rotateY: 112 }} transition={swing} />
      <motion.div className="absolute inset-y-0 left-[44%] w-[12%] origin-top bg-forest" exit={{ scaleY: 0 }} transition={{ duration: 0.35, ease: "easeIn" }} />
      <motion.div className="absolute top-1/2 left-1/2 grid size-20 -translate-1/2 place-content-center rounded-full border-4 border-gold bg-berry" exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
        <svg viewBox="0 0 40 40" className="size-11 fill-none stroke-white stroke-[2.5]">
          <path d="M20 20c-3-9-13-11-13-4s8 6 13 4c5 2 13 3 13-4s-10-5-13 4Zm0 0-6 12m6-12 6 12" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </motion.div>
    </motion.div>
  );
}

type DetailsProps = { exchange: ExchangeDetail; assignment: Assignment; kind: AssignmentKind; onSent: (next: Assignment) => void };

function Details({ exchange, assignment, kind, onSent }: DetailsProps) {
  const { recipient, wishlist } = assignment;
  const told = [wishlist.items, wishlist.avoid, wishlist.note, recipient.liked_categories, recipient.disliked_categories, recipient.interests].some((x) => x.length);
  return (
    <div className="mt-6 grid gap-12">
      <SendGift exchange={exchange} assignment={assignment} kind={kind} onSent={onSent} />
      {told && <section>
        <h2>A little about {recipient.display_name}</h2>
        <ul className="mt-4 grid gap-3">
          {wishlist.items.map((idea, i) => (
            <li key={i} className="rounded-sm border-l-4 border-kraft bg-paper px-5 py-4 break-words">
              <h3>{idea.title}</h3>
              {idea.note && <p className="mt-1">{idea.note}</p>}
              {idea.url && (
                <p className="mt-1">
                  <a href={idea.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-4">
                    See it on {hostOf(idea.url)}<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
              )}
            </li>
          ))}
        </ul>
        {wishlist.avoid && (
          <Notice className="mt-5 break-words"><strong>Please avoid:</strong> {wishlist.avoid}</Notice>
        )}
        {wishlist.note && <p className="mt-5 max-w-[62ch] text-lg break-words">“{wishlist.note}”</p>}
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <Fact name="Enjoys" values={recipient.liked_categories.map((c) => giftCategories[c])} />
          <Fact name="Would rather not get" values={recipient.disliked_categories.map((c) => giftCategories[c])} />
          <Fact name="Interests" values={recipient.interests.map((c) => interests[c])} />
        </dl>
      </section>}
    </div>
  );
}

function Fact({ name, values }: { name: string; values: string[] }) {
  if (!values.length) return null;
  return (
    <div>
      <dt className="text-mute">{name}</dt>
      <dd className="text-lg font-semibold">{values.join(", ")}</dd>
    </div>
  );
}
