"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { messageOf } from "@/lib/api";
import { states, type ExchangeDetail } from "@/lib/catalog";
import { formatDay, formatMoment } from "@/lib/dates";
import { limitCheck } from "@/lib/exchange";
import { formatPaise } from "@/lib/money";
import { PackBox } from "@/components/box/pack-box";
import { BackupOffer, IncomingGift } from "./incoming-gift";
import { Panel } from "./join-panel";
import { LimitField, readLimit } from "./limit-field";
import type { PanelProps } from "./types";
import { Withdraw } from "./withdraw";

export function MembershipPanel({ exchange, send, show }: PanelProps) {
  const { viewer, winning_amount_paise: winner, status, dates } = exchange;
  const leave = useMutation({
    mutationFn: (reason: string | null) => send<void>("/leave", "POST", reason ? { reason } : undefined),
    // A full load, because a private exchange can no longer be shown to someone who has left.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign("/home"),
  });
  if (status === "cancelled")
    return <Panel title="You were in this one"><p>You don&apos;t need to send anything.</p></Panel>;

  const free = ["open", "voting", "review"].includes(status);
  const verdict = winner === null ? null : limitCheck(winner, exchange.postage, viewer.max_total_paise);
  return (
    <>
    <Panel title={free ? "You're in" : "Your box to send"}>
      {verdict && winner !== null && viewer.max_total_paise !== null && (
        <Notice tone="problem">
          The {formatPaise(winner)} budget {verdict === "over" ? "goes" : "could go"} above your {formatPaise(viewer.max_total_paise)} limit
          once postage is added.{free && ` You can leave freely until ${formatMoment(dates.matching_at)}.`}
        </Notice>
      )}
      {status === "open" && !exchange.budgeting.my_option_id && <p>Vote on the budget, then invite someone else along.</p>}
      {free ? <GetReady exchange={exchange} /> : <YourParcel exchange={exchange} />}
      {status !== "completed" && <LimitEditor exchange={exchange} send={send} show={show} />}
      {status !== "completed" && <BackupOffer exchange={exchange} send={send} show={show} />}
      {free && leave.isError && <Notice tone="problem" live>{messageOf(leave.error)}</Notice>}
      {status === "matched" && viewer.parcel !== "sent" && (
        <Withdraw busy={leave.isPending} problem={leave.error && messageOf(leave.error)} onWithdraw={(reason) => leave.mutate(reason)} />
      )}
      {free && (
        <Confirm
          trigger={<Button variant="secondary" busy={leave.isPending}>Leave this exchange</Button>}
          title="Leave this exchange?"
          action="Leave"
          dismiss="Stay"
          onConfirm={() => leave.mutate(null)}
        >
          {status === "open"
            ? "Your vote will be removed. You can join again while there's room."
            : status === "voting"
              ? "Your vote will be removed. Joining has closed, so you can't come back."
              : "You won't be matched. Joining has closed, so you can't come back."}
        </Confirm>
      )}
    </Panel>
    <PackBox exchange={exchange} send={send} show={show} />
    <IncomingGift exchange={exchange} send={send} show={show} />
    </>
  );
}

const tasks = {
  box: { text: "Pack your box and add a photo", href: "#your-box" },
  address: { text: "Add a delivery address", href: "/addresses" },
} as const;

/** What stands between this member and being matched. */
function GetReady({ exchange }: { exchange: ExchangeDetail }) {
  const { needs } = exchange.viewer;
  if (!needs.length)
    return (
      <div>
        <p className="font-semibold text-forest">You&apos;re ready to be matched.</p>
        <Destination exchange={exchange} />
      </div>
    );
  return (
    <Notice>
      <p className="font-semibold">Before {formatMoment(exchange.dates.matching_at)}, you need to:</p>
      <ul className="mt-1 list-disc pl-5">
        {needs.map((need) => (
          <li key={need} className="py-1">
            <Link href={tasks[need].href} className="underline underline-offset-4">{tasks[need].text}</Link>
            {need === "address" && exchange.allowed_states && " in one of this exchange's states"}
          </li>
        ))}
      </ul>
      <p className="mt-1">Otherwise you&apos;ll be taken out when people are matched.</p>
    </Notice>
  );
}

function Destination({ exchange }: { exchange: ExchangeDetail }) {
  const place = exchange.viewer.destination;
  if (!place) return null;
  const matched = exchange.status === "matched";
  return (
    <p className="break-words">
      The box coming to you {matched ? "is going" : "will go"} to {place.city}, {states[place.state_code]} {place.pin_code}.{" "}
      {!matched && <Link href="/addresses" className="underline underline-offset-4">Change</Link>}
    </p>
  );
}

const parcelText = {
  none: "You don't have anyone to send to right now. If that changes, we'll email you.",
  unopened: "Everyone has been matched, and your box has somewhere to go.",
  opened: "You know who your box is for.",
  sent: "You've sent your box. Thank you!",
} as const;

function YourParcel({ exchange }: { exchange: ExchangeDetail }) {
  const { parcel, backup_parcel: backup } = exchange.viewer;
  const over = exchange.status === "completed";
  const page = `/exchanges/${exchange.slug}/assignment` as const;
  return (
    <>
      {backup !== "none" && (
        <Notice>
          <p>{backup === "sent" ? "You sent a second box as a backup sender. That was kind." : "Someone's box was never sent, and you offered to help."}</p>
          <p className="mt-1"><Link href={{ pathname: page, query: { kind: "backup" } }} className="font-semibold underline underline-offset-4">{backup === "unopened" ? "Open the second label" : "See the second label"}</Link></p>
        </Notice>
      )}
      <p>
        {over && parcel !== "sent" ? "This exchange has finished." : parcelText[parcel]}
        {!over && (parcel === "unopened" || parcel === "opened") && ` Post it by ${formatDay(exchange.dates.dispatch_deadline)}.`}
      </p>
      {parcel !== "none" && (
        <Button asChild><Link href={page}>{{ unopened: "See who it's for", opened: "Post your box", sent: "See your box" }[parcel]}</Link></Button>
      )}
      <Destination exchange={exchange} />
    </>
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
