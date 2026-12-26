"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { PriceSourceTag } from "@/components/money/price-breakdown";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ApiError, api, messageOf } from "@/lib/api";
import { carriers, states, type Assignment, type AssignmentKind, type Carrier, type ExchangeDetail, type FullAddress } from "@/lib/catalog";
import { formatDay } from "@/lib/dates";
import { formatAmount, formatPaise } from "@/lib/money";
import { speedPost } from "@/lib/tariff";

type Props = { exchange: ExchangeDetail; assignment: Assignment; kind: AssignmentKind; onSent: (next: Assignment) => void };

/** Finishing, posting and following the box, in the order it happens. */
export function SendGift({ exchange, assignment, kind, onSent }: Props) {
  const [correcting, setCorrecting] = useState(false);
  const { shipment, recipient } = assignment;
  const url = `/exchanges/${encodeURIComponent(exchange.slug)}/my-assignment`;
  if (shipment && !correcting)
    return <Sent assignment={assignment} over={exchange.status !== "matched"} onCorrect={() => setCorrecting(true)} />;
  if (exchange.status !== "matched") return <p>This exchange is over.</p>;
  const form = (
    <SentForm
      assignment={assignment}
      url={`${url}/sent?kind=${kind}`}
      onSent={(next) => {
        setCorrecting(false);
        onSent(next);
      }}
      onCancel={shipment ? () => setCorrecting(false) : undefined}
    />
  );
  if (shipment) return <section><h2>Correct the details</h2><div className="mt-4">{form}</div></section>;
  return (
    <section>
      <h2>Post your box by {formatDay(assignment.send_by)}</h2>
      <ol className="mt-6 grid gap-10">
        <Step number={1} title={kind === "backup" ? "Pack another box" : "Add a finishing touch"}>
          <p>
            {kind === "backup" && <>Fill it with about <strong>{formatPaise(exchange.winning_amount_paise ?? 0)}</strong> of things from your city. </>}
            Write a note about where you live, and leave your name out if you&apos;d like to stay a mystery. Check what they avoid, below. Food must be
            factory-sealed.
          </p>
        </Step>
        <Step number={2} title="Know the postage">
          <Postage assignment={assignment} limit={exchange.viewer.max_total_paise} budget={exchange.winning_amount_paise ?? 0} />
        </Step>
        <Step number={3} title="Write the address on the parcel">
          <Address url={`${url}/address?kind=${kind}`} name={recipient.display_name} />
        </Step>
        <Step number={4} title="Post it, then tell us">
          <p className="mb-5">Keep the receipt. The number on it is how you&apos;ll follow the parcel.</p>
          {form}
        </Step>
      </ol>
    </section>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-x-5 gap-y-2 sm:grid-cols-[2.5rem_1fr]">
      <span aria-hidden className="wide text-3xl leading-none font-bold text-berry">{number}</span>
      <div className="min-w-0 max-w-xl">
        <h3>{title}</h3>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  );
}

function Postage({ assignment, limit, budget }: { assignment: Assignment; limit: number | null; budget: number }) {
  const { postage } = assignment;
  const above = limit !== null && postage.some((band) => budget + band.to_paise >= limit);
  return (
    <>
      <p>You pay this at the post office counter. We don&apos;t handle the money or add anything to it.</p>
      <table className="mt-4 w-full rounded border border-line bg-paper text-left tabular-nums">
        <caption className="sr-only">Speed Post prices for this parcel, before GST</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="px-4 py-2 font-normal text-mute">Packed weight</th>
            <th scope="col" className="px-4 py-2 text-right font-normal text-mute">Price before GST</th>
          </tr>
        </thead>
        <tbody>
          {postage.map((band) => (
            <tr key={band.max_weight_grams} className="border-b border-dashed border-line last:border-0">
              <th scope="row" className="px-4 py-2.5 font-normal">Up to {band.max_weight_grams < 1000 ? `${band.max_weight_grams} g` : `${band.max_weight_grams / 1000} kg`}</th>
              <td className="px-4 py-2.5 text-right text-lg font-semibold">
                {formatAmount(band.from_paise === band.to_paise ? band.from_paise : { from: band.from_paise, to: band.to_paise })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-base text-mute">
        <PriceSourceTag kind="published_tariff" /> India Post&apos;s <a href={speedPost.source} className="underline underline-offset-3">Speed Post prices</a> of {speedPost.effective}, for a parcel posted from your
        saved address. A large, light box or anything over 1 kg costs more. The counter has the final price, so ask before you pay.
      </p>
      {above && limit !== null && (
        <Notice className="mt-4">With postage this could pass your {formatPaise(limit)} limit. A lighter or smaller box costs less to send.</Notice>
      )}
    </>
  );
}

function Address({ url, name }: { url: string; name: string }) {
  const reveal = useMutation({ mutationFn: () => api<FullAddress>(url, { method: "POST" }), gcTime: 0 });
  const [copied, setCopied] = useState(false);
  const address = reveal.data;
  if (!address)
    return (
      <div className="grid justify-items-start gap-4">
        <p>Use it only for this parcel. We keep a record each time it&apos;s opened.</p>
        {reveal.isError && <Notice tone="problem" live>{messageOf(reveal.error)}</Notice>}
        <Button variant="secondary" busy={reveal.isPending} onClick={() => reveal.mutate()}>Show {name}&apos;s address</Button>
      </div>
    );
  const lines = [
    address.recipient_name, address.line1, address.line2, address.landmark && `Near ${address.landmark}`,
    `${address.city}, ${states[address.state_code]} ${address.pin_code}`, `Phone +91 ${address.phone.slice(0, 5)} ${address.phone.slice(5)}`,
  ].filter((line): line is string => !!line);
  return (
    <div className="grid justify-items-start gap-4">
      <address className="w-full rounded-sm border-l-4 border-kraft bg-paper px-5 py-4 text-lg break-words not-italic">
        {lines.map((line, i) => <span key={line} className={i === 0 ? "block font-semibold" : "block"}>{line}</span>)}
      </address>
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(lines.join("\n")).then(() => setCopied(true), () => undefined)}>Copy address</Button>
        <p role="status">{copied && "Copied."}</p>
      </div>
      <p className="text-base text-mute">
        Couriers usually want a sender&apos;s name and address too. To stay secret, use only your initials and ask what else is required.
      </p>
    </div>
  );
}

function SentForm({ assignment, url, onSent, onCancel }: { assignment: Assignment; url: string; onSent: (next: Assignment) => void; onCancel?: () => void }) {
  const [carrier, setCarrier] = useState<Carrier>(assignment.shipment?.carrier ?? "india_post");
  const [number, setNumber] = useState(assignment.shipment?.tracking_number ?? "");
  const save = useMutation({
    mutationFn: () => api<Assignment>(url, { method: "POST", body: { carrier, tracking_number: number.trim() } }),
    onSuccess: onSent,
  });
  const badNumber = save.error instanceof ApiError ? save.error.fields?.tracking_number : undefined;
  return (
    <form
      method="post"
      noValidate
      className="grid max-w-md gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}
    >
      <SelectField label="Sent with" value={carrier} onChange={(e) => setCarrier(e.target.value as Carrier)}>
        {Object.entries(carriers).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
      </SelectField>
      <TextField label="Tracking number" hint="It's printed on your receipt. Only you will see it." autoComplete="off" autoCapitalize="characters" value={number} onChange={(e) => setNumber(e.target.value)} error={badNumber} />
      {save.isError && !badNumber && <Notice tone="problem" live>{messageOf(save.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={save.isPending}>{onCancel ? "Save changes" : "I've sent it"}</Button>
        {onCancel && <Button variant="secondary" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

function Sent({ assignment, over, onCorrect }: { assignment: Assignment; over: boolean; onCorrect: () => void }) {
  const { recipient, shipment } = assignment;
  if (!shipment) return null;
  const carrier = carriers[shipment.carrier];
  return (
    <section>
      <h2>{shipment.received_at ? `${recipient.display_name} has your box` : "Your box is on its way"}</h2>
      {shipment.thank_you && (
        <figure className="mt-5 max-w-xl rounded-sm border-l-4 border-gold bg-paper px-5 py-4">
          <blockquote className="text-xl leading-snug font-medium break-words">{shipment.thank_you}</blockquote>
          <figcaption className="mt-2 text-mute">From {recipient.display_name}</figcaption>
        </figure>
      )}
      <p className="mt-4 max-w-[62ch]">
        Sent {formatDay(shipment.sent_at)} with {carrier.name}
        {shipment.tracking_number && <>, tracking number <strong className="break-all">{shipment.tracking_number}</strong></>}.
        {!shipment.received_at && !over && " We've told them it's coming, without saying who from. We'll let you know when they have it."}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {shipment.tracking_number && carrier.track && !shipment.received_at && (
          <a href={carrier.track} target="_blank" rel="noopener noreferrer" className="py-2 font-semibold underline underline-offset-4">
            Track it on {carrier.name}&apos;s website<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        {!shipment.received_at && !over && <Button variant="quiet" className="-ml-2" onClick={onCorrect}>Correct the details</Button>}
      </div>
    </section>
  );
}
