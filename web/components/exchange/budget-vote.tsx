"use client";

import { useMutation } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Notice } from "@/components/ui/notice";
import { messageOf } from "@/lib/api";
import type { Budgeting } from "@/lib/catalog";
import { formatMoment } from "@/lib/dates";
import { limitCheck, postageOf } from "@/lib/exchange";
import { addAmounts, formatAmount, formatPaise } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PanelProps } from "./types";

export function BudgetVote({ exchange, send, show }: PanelProps) {
  const { budgeting, viewer, winning_amount_paise: winner, dates, status } = exchange;
  const vote = useMutation({
    // Votes are sent one after another, so the last one clicked is the one that counts.
    scope: { id: `vote-${exchange.slug}` },
    mutationFn: (option_id: string) => send<Budgeting>("/votes", "POST", { option_id }),
    onSuccess: (budgeting) => show({ ...exchange, budgeting }),
  });
  const voting = status === "open" || status === "voting";
  const canVote = voting && viewer.is_member;
  const total = budgeting.options.reduce((sum, option) => sum + option.votes, 0);
  const top = Math.max(...budgeting.options.map((option) => option.votes));
  const tied = winner !== null && budgeting.options.filter((option) => option.votes === top).length > 1;
  const chosen = vote.isPending ? vote.variables : budgeting.my_option_id;

  return (
    <section>
      <h2>{voting ? "Vote on the budget" : "The budget"}</h2>
      <p className="mt-2 max-w-[62ch] text-mute">
        {voting
          ? `Most votes wins. If there's a tie, the lower budget wins. ${canVote ? "You can change your vote until" : "Voting closes"} ${formatMoment(dates.voting_deadline)}.`
          : tied
            ? `${total ? "The vote was tied" : "Nobody voted"}, so the lower budget won.`
            : "Most votes won."}
      </p>
      <ul className="mt-5 grid max-w-xl gap-3 tabular-nums">
        {budgeting.options.map((option) => {
          const mine = option.id === chosen;
          const won = option.amount_paise === winner;
          const limit = limitCheck(option.amount_paise, budgeting.postage, viewer.max_total_paise);
          const votes = option.votes === 1 ? "1 vote" : `${option.votes} votes`;
          const body = (
            <>
              <span className="flex items-baseline justify-between gap-4">
                <span className="text-xl font-bold">
                  {formatPaise(option.amount_paise)}
                  {won && <span className="ml-2 text-base font-semibold text-forest">Winner</span>}
                  {mine && <span className="ml-2 text-base font-semibold text-forest">Your vote</span>}
                </span>
                <span>{votes}</span>
              </span>
              <span aria-hidden className="my-2 block h-2.5 overflow-hidden rounded-full bg-line">
                <motion.span
                  className="block h-full origin-left rounded-full bg-forest"
                  initial={false}
                  animate={{ scaleX: total ? option.votes / total : 0 }}
                  transition={{ duration: 0.35 }}
                />
              </span>
              <span className="block text-base text-mute">
                {formatAmount(addAmounts(option.amount_paise, postageOf(budgeting.postage)))} with postage, plus GST
              </span>
              {limit && viewer.max_total_paise !== null && (
                <span className="block text-base font-semibold text-berry">
                  {limit === "over" ? "Above" : "Could go above"} your {formatPaise(viewer.max_total_paise)} limit
                </span>
              )}
            </>
          );
          const box = cn("block w-full rounded-xl border-2 bg-paper p-4 text-left", mine || won ? "border-forest" : "border-line");
          return (
            <li key={option.id}>
              {canVote ? (
                <button type="button" aria-pressed={mine} className={cn(box, "transition-colors hover:border-forest")} onClick={() => !mine && vote.mutate(option.id)}>
                  <span className="sr-only">Vote for </span>
                  {body}
                </button>
              ) : (
                <div className={box}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {vote.isError && <Notice tone="problem" live className="mt-4 max-w-xl">{messageOf(vote.error)}</Notice>}
      <p role="status" className="sr-only">{vote.isSuccess && "Your vote is counted."}</p>
    </section>
  );
}
