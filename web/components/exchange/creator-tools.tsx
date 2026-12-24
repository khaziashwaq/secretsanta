"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { messageOf } from "@/lib/api";
import type { ExchangeDetail } from "@/lib/catalog";
import { inviteLink } from "@/lib/use-invite";
import type { PanelProps } from "./types";

export function CreatorTools({ exchange, send, show }: PanelProps) {
  const link = inviteLink(exchange.slug, exchange.invite_token);
  const isPrivate = exchange.visibility === "private";
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const cancel = useMutation({ mutationFn: () => send<ExchangeDetail>("/cancel"), onSuccess: show });
  const renew = useMutation({
    mutationFn: () => send<ExchangeDetail>("/invite"),
    onSuccess: (next) => {
      setCopied(null);
      show(next);
    },
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };
  const problem = cancel.error ?? renew.error;

  return (
    <section className="grid gap-4">
      <h2 className="text-2xl sm:text-2xl">Run your exchange</h2>
      {exchange.status === "open" && (
        <div className="grid justify-items-start gap-3">
          <div className="w-full">
            <TextField
              label={isPrivate ? "Invitation link" : "Link to share"}
              hint={isPrivate ? "Anyone with this link can see and join." : undefined}
              readOnly
              value={link}
              onFocus={(event) => event.target.select()}
            />
          </div>
          <Button onClick={() => void copy()}>Copy link</Button>
          <p role="status" className={copied ? "" : "sr-only"}>
            {copied === "yes" && "Copied."}
            {copied === "failed" && "Your browser blocked copying. Select the link above instead."}
          </p>
          {isPrivate && (
            <Confirm
              trigger={<Button variant="quiet" className="-ml-2" busy={renew.isPending}>Replace the link</Button>}
              title="Replace the invitation link?"
              action="Replace link"
              dismiss="Keep it"
              onConfirm={() => renew.mutate()}
            >
              The old link stops working. People who already joined stay in.
            </Confirm>
          )}
        </div>
      )}
      {problem && <Notice tone="problem" live>{messageOf(problem)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="secondary"><Link href={`/exchanges/${exchange.slug}/edit`}>Edit</Link></Button>
        <Confirm
          trigger={<Button variant="secondary" className="border-berry text-berry hover:bg-berry-soft" busy={cancel.isPending}>Cancel exchange</Button>}
          title="Cancel this exchange?"
          action="Cancel exchange"
          dismiss="Keep it"
          onConfirm={() => cancel.mutate()}
        >
          {exchange.member_count > 1 ? `It ends for all ${exchange.member_count} people in it.` : "It ends for good."} This can&apos;t be undone.
        </Confirm>
      </div>
    </section>
  );
}
