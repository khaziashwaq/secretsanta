"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { brand } from "@/config/brand";
import { messageOf } from "@/lib/api";
import type { ExchangeDetail } from "@/lib/catalog";
import { placeOf } from "@/lib/exchange";
import { rememberReturnPath } from "@/lib/return-path";
import { useSession } from "@/lib/use-session";
import { LimitField, readLimit } from "./limit-field";
import type { PanelProps } from "./types";

export function JoinPanel(props: PanelProps) {
  const { exchange } = props;
  const { status } = useSession();
  const path = `/exchanges/${exchange.slug}`;
  const block = exchange.viewer.join_block;

  if (block === "closed" || block === "full")
    return (
      <Panel title={block === "full" ? "This exchange is full" : "Joining has closed"}>
        <p>{block === "full" ? "Someone may still leave before joining closes. Or try another one." : "You can still find another one."}</p>
        <Button asChild><Link href="/explore">Find another exchange</Link></Button>
      </Panel>
    );
  if (status !== "signed_in")
    return (
      <Panel title="Join this exchange">
        {exchange.allowed_states && <p>It&apos;s only for people in {placeOf(exchange.allowed_states)}.</p>}
        <p>You need an account first. We&apos;ll bring you back here.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/register" onClick={() => rememberReturnPath(path)}>Sign up to join</Link></Button>
          <Button asChild variant="secondary"><Link href={`/login?next=${encodeURIComponent(path)}`}>Log in</Link></Button>
        </div>
      </Panel>
    );
  if (block === "email_not_verified")
    return (
      <Panel title="Confirm your email to join">
        <p>Open the link we sent you, or ask for a new one from your home page.</p>
        <Button asChild><Link href="/home" onClick={() => rememberReturnPath(path)}>Go to my home page</Link></Button>
      </Panel>
    );
  if (block === "owes_a_box")
    return (
      <Panel title="You still owe someone a box">
        <p>You were matched in an earlier exchange and we never heard that you sent your box. Write to us to put it right, then you can join again.</p>
        <Button asChild><a href={`mailto:${brand.supportEmail}`}>Write to us</a></Button>
      </Panel>
    );
  if (block)
    return (
      <Panel title={`Only for people in ${placeOf(exchange.allowed_states)}`}>
        <p>{block === "state_needed" ? "Add your state to your profile, then come back to join." : "Your profile says you live somewhere else."}</p>
        <Button asChild variant={block === "state_needed" ? "primary" : "secondary"}><Link href="/profile">Edit your profile</Link></Button>
      </Panel>
    );
  return <JoinForm {...props} />;
}

function JoinForm({ send, show }: PanelProps) {
  const [limit, setLimit] = useState("");
  const [tried, setTried] = useState(false);
  const paise = readLimit(limit);
  const join = useMutation({
    mutationFn: () => send<ExchangeDetail>("/join", "POST", { max_total_paise: paise }),
    onSuccess: show,
  });
  return (
    <Panel title="Join this exchange">
      <p>You&apos;ll vote on a budget, pack a box from your city, then post it to whoever you&apos;re matched with. You can leave freely until matching.</p>
      <form
        method="post"
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (paise !== undefined && !join.isPending) join.mutate();
        }}
      >
        <LimitField value={limit} onChange={setLimit} invalid={tried && paise === undefined} />
        {join.isError && <Notice tone="problem" live>{messageOf(join.error)}</Notice>}
        <Button type="submit" busy={join.isPending}>{join.isPending ? "Joining" : "Join exchange"}</Button>
      </form>
    </Panel>
  );
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded bg-kraft p-3">
      <div className="grid gap-4 rounded-sm bg-paper p-5">
        <h2 className="text-2xl break-words sm:text-2xl">{title}</h2>
        {children}
      </div>
    </section>
  );
}
