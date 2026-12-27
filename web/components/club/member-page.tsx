"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AddressFields } from "@/components/account/address-fields";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ApiError, api, messageOf } from "@/lib/api";
import type { Membership } from "@/lib/club";
import { formatDay } from "@/lib/dates";
import { clubAddressSchema, emailSchema, showErrors } from "@/lib/forms";
import { useLinkToken } from "@/lib/use-link-token";
import { emptyAddress } from "./join-form";

/** Opened by the private link in a member's email. The key stays in the browser and travels in a header. */
export function MemberPage({ slug }: { slug: string }) {
  const token = useLinkToken();
  const key = ["club-membership", slug, token];
  const found = useQuery({
    queryKey: key,
    queryFn: () => api<Membership>(`/clubs/${slug}/member`, { headers: { "X-Member-Key": token! } }),
    enabled: Boolean(token),
  });
  if (token === undefined) return <Loading what="your membership" />;
  if (!token || (found.error instanceof ApiError && found.error.status === 404)) return <AskForLink slug={slug} broken={Boolean(token)} />;
  if (found.isPending) return <Loading what="your membership" />;
  if (found.isError) return <LoadProblem error={found.error} retry={() => void found.refetch()} />;
  return <Details membership={found.data} token={token} queryKey={key} />;
}

function AskForLink({ slug, broken }: { slug: string; broken: boolean }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const form = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  const submit = form.handleSubmit(async (body) => {
    setProblem(null);
    try {
      await api(`/clubs/${slug}/link`, { method: "POST", body });
      setSent(true);
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  return (
    <>
      <h1>{broken ? "This link isn't valid" : "Get your private link"}</h1>
      {sent ? (
        <div role="status" className="mt-4 text-lg">If that email belongs to a member, their link is on its way. It can land in spam.</div>
      ) : (
        <>
          <p className="mt-4 text-lg">Enter the email you joined with, and we&apos;ll send your link again.</p>
          <form method="post" onSubmit={submit} noValidate className="mt-6 grid max-w-md gap-5">
            {problem && <Notice tone="problem" live>{problem}</Notice>}
            <TextField label="Email" type="email" autoComplete="email" inputMode="email" error={form.formState.errors.email?.message} {...form.register("email")} />
            <div><Button type="submit" busy={form.formState.isSubmitting}>Send my link</Button></div>
          </form>
        </>
      )}
      <p className="mt-8"><Link href={`/c/${slug}`} className="inline-block py-1 underline underline-offset-4">Back to the club&apos;s page</Link></p>
    </>
  );
}

const statusText = {
  active: "You're on the list. Your club posts to you once each month's payment reaches them.",
  paused: "You're paused, so you won't be on the list for new boxes.",
  cancelled: "You've cancelled. We erase your address 60 days after you leave.",
};

function Details({ membership, token, queryKey }: { membership: Membership; token: string; queryKey: unknown[] }) {
  const queries = useQueryClient();
  const [moving, setMoving] = useState(false);
  const { club_slug: slug, club_name: name, status } = membership;
  const show = (next: Membership) => queries.setQueryData(queryKey, next);
  const send = (path: string, method: string, body: unknown) =>
    api<Membership>(`/clubs/${slug}/member${path}`, { method, body, headers: { "X-Member-Key": token } });
  const change = useMutation({ mutationFn: (next: Membership["status"]) => send("/status", "PUT", { status: next }), onSuccess: show });

  return (
    <>
      <h1 className="break-words">{name}</h1>
      <p className="mt-2 text-xl">Your membership</p>
      <p className="mt-4 text-lg">{statusText[status]}</p>
      {change.isError && <Notice tone="problem" live className="mt-4">{messageOf(change.error)}</Notice>}
      {status !== "active" && <Notice className="mt-4">This doesn&apos;t stop an automatic payment. If you set one up, pause or cancel it in Razorpay too.</Notice>}
      <div className="mt-5 flex flex-wrap gap-3">
        {status === "active" ? (
          <>
            <Button asChild><a href={membership.payment_url} rel="noreferrer">Pay on Razorpay</a></Button>
            <Button variant="secondary" busy={change.isPending} onClick={() => change.mutate("paused")}>Pause</Button>
          </>
        ) : (
          membership.going_to && <Button busy={change.isPending} onClick={() => change.mutate("active")}>{status === "paused" ? "Start again" : "Rejoin"}</Button>
        )}
        {status !== "cancelled" && (
          <Confirm trigger={<Button variant="quiet">Cancel membership</Button>} title="Cancel your membership?" action="Cancel membership" dismiss="Stay" onConfirm={() => change.mutate("cancelled")}>
            You&apos;ll still get anything you&apos;ve already paid for. If you pay automatically, stop that in Razorpay too: we can&apos;t do it for you.
          </Confirm>
        )}
      </div>

      <section className="mt-12">
        <h2>Where it goes</h2>
        {moving ? (
          <Move send={(body) => send("/address", "PUT", body)} saved={(next) => { show(next); setMoving(false); }} cancel={() => setMoving(false)} />
        ) : (
          <>
            <p className="mt-2 text-lg">{membership.going_to ? <>Your saved address in <strong>{membership.going_to}</strong>.</> : "We've erased your address."}</p>
            <p className="mt-1 text-mute">We only show the city and PIN code here, in case someone else opens this page.</p>
            <Button variant="secondary" className="mt-4" onClick={() => setMoving(true)}>{membership.going_to ? "Change address" : "Add an address"}</Button>
          </>
        )}
      </section>

      <section className="mt-12">
        <h2>Your boxes</h2>
        {membership.parcels.length === 0 ? (
          <p className="mt-2">Boxes appear here once {name} has your payment.</p>
        ) : (
          <ul className="mt-4 border-t border-line">
            {membership.parcels.map((parcel) => (
              <li key={parcel.box_id} className="border-b border-line py-4">
                <h3 className="break-words">{parcel.title}</h3>
                <p>{parcel.posted_at ? `Posted on ${formatDay(parcel.posted_at)}.` : "Paid. Not posted yet."}{parcel.tracking && <> Tracking number <strong>{parcel.tracking}</strong>.</>}</p>
                {parcel.lost_at ? (
                  <p className="mt-1">{parcel.sorted_at ? `${name} has marked this as sorted.` : `You told ${name} it hasn't arrived.`}</p>
                ) : parcel.can_report ? (
                  <Lost title={parcel.title} send={(note) => send(`/lost/${parcel.box_id}`, "POST", { note })} saved={show} />
                ) : (
                  parcel.report_from && <p className="mt-1 text-mute">If it hasn&apos;t come by {formatDay(parcel.report_from)}, you can report it here.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Move({ send, saved, cancel }: { send: (body: unknown) => Promise<Membership>; saved: (next: Membership) => void; cancel: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(clubAddressSchema), defaultValues: emptyAddress });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (body) => {
    setProblem(null);
    try {
      saved(await send(body));
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  return (
    <form method="post" onSubmit={submit} noValidate className="mt-4 grid gap-5 rounded-2xl border border-line bg-paper p-5 sm:grid-cols-2 sm:p-6">
      {problem && <Notice tone="problem" live className="sm:col-span-2">{problem}</Notice>}
      <AddressFields field={(key) => ({ error: errors[key]?.message, ...form.register(key) })} />
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" busy={isSubmitting}>Save address</Button>
        <Button variant="secondary" onClick={cancel}>Keep the old one</Button>
      </div>
    </form>
  );
}

function Lost({ title, send, saved }: { title: string; send: (note: string) => Promise<Membership>; saved: (next: Membership) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const report = useMutation({ mutationFn: () => send(note.trim()), onSuccess: saved });
  if (!open) return <Button variant="secondary" className="mt-3" onClick={() => setOpen(true)}>It hasn&apos;t arrived</Button>;
  return (
    <div className="mt-3 grid max-w-lg gap-3">
      <TextAreaField label={`Anything they should know about ${title}?`} optional rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      {report.isError && <Notice tone="problem" live>{messageOf(report.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button busy={report.isPending} onClick={() => report.mutate()}>Tell them</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Not yet</Button>
      </div>
    </div>
  );
}
