"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { messageOf } from "@/lib/api";
import type { ExchangeDetail } from "@/lib/catalog";
import { formatDay } from "@/lib/dates";
import { Panel } from "./join-panel";
import type { PanelProps } from "./types";

/** The gift this member is getting. Nothing here can say who or where it is from. */
export function IncomingGift({ exchange, send, show }: PanelProps) {
  const [form, setForm] = useState<"received" | "problem" | null>(null);
  const [note, setNote] = useState("");
  const { incoming } = exchange.viewer;
  const received = useMutation({
    mutationFn: () => send<ExchangeDetail>("/received", "POST", { thank_you: note }),
    onSuccess: (next) => {
      setForm(null);
      show(next);
    },
  });
  if (!incoming) return null;
  const over = exchange.status !== "matched";
  return (
    <Panel title="The box coming to you">
      {incoming.state === "waiting" && (
        <p>{over ? "We're sorry that your box never came." : "It's packed and waiting. We'll tell you when it's in the post."}</p>
      )}
      {incoming.state === "sent" && incoming.sent_at && (
        <p>{over ? "It was posted" : "It's on its way! It was posted"} on {formatDay(incoming.sent_at)}.</p>
      )}
      {incoming.state === "received" && <p>It arrived. We&apos;ve told the person who sent it.</p>}
      {incoming.problem_open && <Notice>We&apos;re looking into the problem with your box, and we&apos;ll be in touch.</Notice>}

      {incoming.state === "sent" && form === null && <Button onClick={() => setForm("received")}>I&apos;ve got my box</Button>}
      {form === "received" && (
        <form
          method="post"
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!received.isPending) received.mutate();
          }}
        >
          <TextAreaField label="Thank whoever sent it" optional rows={4} maxLength={500} hint="Only they will see it, with your display name." value={note} onChange={(e) => setNote(e.target.value)} />
          {received.isError && <Notice tone="problem" live>{messageOf(received.error)}</Notice>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" busy={received.isPending}>It arrived</Button>
            <Button variant="secondary" onClick={() => setForm(null)}>Not yet</Button>
          </div>
        </form>
      )}
      {incoming.state !== "waiting" && !over && !incoming.problem_open && form === null && (
        <Button variant="quiet" className="-ml-2 justify-self-start" onClick={() => setForm("problem")}>Something&apos;s wrong</Button>
      )}
      {form === "problem" && <ProblemForm exchange={exchange} send={send} show={show} close={() => setForm(null)} />}
    </Panel>
  );
}

function ProblemForm({ exchange, send, show, close }: PanelProps & { close: () => void }) {
  const { incoming } = exchange.viewer;
  const missing = incoming?.state === "sent";
  const [kind, setKind] = useState("");
  const [details, setDetails] = useState("");
  const [tried, setTried] = useState(false);
  const report = useMutation({
    mutationFn: () => send<ExchangeDetail>("/problem", "POST", { kind, details }),
    onSuccess: (next) => {
      close();
      show(next);
    },
  });
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (kind && !report.isPending) report.mutate();
      }}
    >
      <SelectField label="What's wrong?" value={kind} onChange={(e) => setKind(e.target.value)} error={tried && !kind ? "Choose what's wrong." : undefined}>
        <option value="">Choose one</option>
        {missing && <option value="missing">It hasn&apos;t arrived</option>}
        <option value="damaged">It arrived damaged</option>
        <option value="unsafe">It&apos;s unsafe or offensive</option>
      </SelectField>
      <TextAreaField label="Details" optional rows={3} maxLength={500} hint="Only our administrators will see this." value={details} onChange={(e) => setDetails(e.target.value)} />
      {missing && !incoming.may_report_missing && kind === "missing" && (
        <Notice>Boxes can take until {formatDay(exchange.dates.delivery_deadline)}. If it isn&apos;t here by then, tell us and we&apos;ll look for a backup sender.</Notice>
      )}
      {report.isError && <Notice tone="problem" live>{messageOf(report.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={report.isPending}>Send</Button>
        <Button variant="secondary" onClick={close}>Cancel</Button>
      </div>
    </form>
  );
}

/** Offering to send a second box if someone else's sender doesn't come through. */
export function BackupOffer({ exchange, send, show }: PanelProps) {
  const willing = exchange.viewer.backup_volunteer;
  const change = useMutation({
    mutationFn: () => send<ExchangeDetail>("/volunteer", "PUT", { volunteer: !willing }),
    onSuccess: show,
  });
  return (
    <div className="border-t border-line pt-4">
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 size-5 shrink-0 accent-forest" checked={change.isPending ? !willing : willing} disabled={change.isPending} onChange={() => change.mutate()} />
        <span>
          <span className="font-semibold">I&apos;ll be a backup sender</span>
          <span className="block text-base text-mute">If someone&apos;s box never gets sent, we may ask you to pack them one too.</span>
        </span>
      </label>
      {change.isError && <Notice tone="problem" live className="mt-3">{messageOf(change.error)}</Notice>}
    </div>
  );
}
