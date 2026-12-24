"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { messageOf } from "@/lib/api";
import type { ExchangeDetail } from "@/lib/catalog";
import { formatMoment } from "@/lib/dates";
import { limitCheck } from "@/lib/exchange";
import { formatPaise } from "@/lib/money";
import { Panel } from "./join-panel";
import { LimitField, readLimit } from "./limit-field";
import type { PanelProps } from "./types";

export function MembershipPanel({ exchange, send, show }: PanelProps) {
  const { viewer, winning_amount_paise: winner, status, dates } = exchange;
  const leave = useMutation({
    mutationFn: () => send<void>("/leave"),
    // A full load, because a private exchange can no longer be shown to someone who has left.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign("/home"),
  });
  if (status === "cancelled")
    return <Panel title="You were in this one"><p>Nobody was matched, so there&apos;s nothing to send.</p></Panel>;

  const free = ["open", "voting", "review"].includes(status);
  const verdict = winner === null ? null : limitCheck(winner, exchange.postage, viewer.max_total_paise);
  return (
    <Panel title="You're in">
      {verdict && winner !== null && viewer.max_total_paise !== null && (
        <Notice tone="problem">
          The {formatPaise(winner)} budget {verdict === "over" ? "goes" : "could go"} above your {formatPaise(viewer.max_total_paise)} limit
          once postage is added. You can leave freely until {formatMoment(dates.matching_at)}.
        </Notice>
      )}
      {status === "open" && !exchange.budgeting.my_option_id && <p>Vote on the budget, then invite someone else along.</p>}
      <LimitEditor exchange={exchange} send={send} show={show} />
      {leave.isError && <Notice tone="problem" live>{messageOf(leave.error)}</Notice>}
      {free && (
        <Confirm
          trigger={<Button variant="secondary" busy={leave.isPending}>Leave this exchange</Button>}
          title="Leave this exchange?"
          action="Leave"
          dismiss="Stay"
          onConfirm={() => leave.mutate()}
        >
          {status === "open"
            ? "Your vote will be removed. You can join again while there's room."
            : status === "voting"
              ? "Your vote will be removed. Joining has closed, so you can't come back."
              : "You won't be matched. Joining has closed, so you can't come back."}
        </Confirm>
      )}
    </Panel>
  );
}

function LimitEditor({ exchange, send, show }: PanelProps) {
  const current = exchange.viewer.max_total_paise;
  const [text, setText] = useState<string | null>(null);
  const paise = readLimit(text ?? "");
  const save = useMutation({
    mutationFn: () => send<ExchangeDetail>("/membership", "PATCH", { max_total_paise: paise }),
    onSuccess: (next) => {
      show(next);
      setText(null);
    },
  });
  if (text === null)
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p>{current === null ? "You haven't set a spending limit." : <>Your limit is <strong>{formatPaise(current)}</strong>.</>}</p>
        <Button variant="quiet" className="-ml-2" onClick={() => setText(current === null ? "" : String(current / 100))}>{current === null ? "Set a limit" : "Change limit"}</Button>
      </div>
    );
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (paise !== undefined && !save.isPending) save.mutate();
      }}
    >
      <LimitField value={text} onChange={setText} invalid={paise === undefined} />
      {save.isError && <Notice tone="problem" live>{messageOf(save.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={save.isPending}>Save limit</Button>
        <Button variant="secondary" onClick={() => setText(null)}>Cancel</Button>
      </div>
    </form>
  );
}
