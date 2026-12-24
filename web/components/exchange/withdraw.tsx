"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";

const reasons = {
  postage: "Postage would go above my limit",
  budget: "The gift costs more than I can spend",
  time: "I can't send it in time",
  other: "Something else",
};

type Props = { busy: boolean; problem: string | null; onWithdraw: (reason: string) => void };

/** Leaving after matching: possible, but with the consequences in plain sight. */
export function Withdraw({ busy, problem, onWithdraw }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  if (!open)
    return <Button variant="quiet" className="-ml-2 justify-self-start" onClick={() => setOpen(true)}>I can&apos;t send a gift after all</Button>;
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4 border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (reason && !busy) onWithdraw(reason);
      }}
    >
      <h3>Withdraw from this exchange</h3>
      <p>We&apos;ll find your recipient another Santa. You won&apos;t receive a gift, and you can&apos;t come back.</p>
      <SelectField label="Why?" hint="Only our administrators can see this." value={reason} onChange={(e) => setReason(e.target.value)} error={tried && !reason ? "Choose a reason." : undefined}>
        <option value="">Choose a reason</option>
        {Object.entries(reasons).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </SelectField>
      {problem && <Notice tone="problem" live>{problem}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" busy={busy}>{busy ? "Withdrawing" : "Withdraw"}</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Stay in</Button>
      </div>
    </form>
  );
}
