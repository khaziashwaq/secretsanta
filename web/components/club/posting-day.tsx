"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import { postingQuery, type ParcelAction, type Posting, type PostingRow } from "@/lib/club";
import { formatDay } from "@/lib/dates";

const people = (count: number) => (count === 1 ? "1 person" : `${count} people`);

export function PostingDay({ id }: { id: string }) {
  const queries = useQueryClient();
  const query = postingQuery(id);
  const posting = useQuery(query);
  const show = (next: Posting) => {
    queries.setQueryData(query.queryKey, next);
    void queries.invalidateQueries({ queryKey: ["my-club", "boxes"] });
    void queries.invalidateQueries({ queryKey: ["my-club", "members"] });
  };
  const change = useMutation({
    mutationFn: ({ action, rows }: { action: ParcelAction; rows: PostingRow[] }) =>
      api<Posting>(`/my-club/boxes/${id}/parcels`, { method: "PUT", body: { action, member_ids: rows.map((row) => row.member_id) } }),
    onSuccess: show,
  });
  if (posting.isPending) return <Loading what="your posting list" />;
  if (posting.isError) return <LoadProblem error={posting.error} retry={() => void posting.refetch()} />;

  const { box, rows } = posting.data;
  const lost = rows.filter((row) => row.lost_at && !row.sorted_at);
  const unpaid = rows.filter((row) => !row.paid);
  const ready = rows.filter((row) => row.paid && !row.posted_at);
  const posted = rows.filter((row) => row.posted_at);
  const act = (action: ParcelAction, chosen: PostingRow[]) => change.mutate({ action, rows: chosen });
  const busy = change.isPending;

  return (
    <>
      <h1>Posting day</h1>
      <p className="mt-3 text-lg break-words"><strong>{box.title}</strong>. Orders {box.state === "past" ? "closed" : "close"} on {formatDay(box.closes_on)}, posting from {formatDay(box.posts_on)}.</p>
      {change.isError && <Notice tone="problem" live className="mt-5">{messageOf(change.error)}</Notice>}
      {rows.length === 0 && <p className="mt-6 max-w-[56ch]">Nobody is on the list for this box yet. New members show up here by themselves.</p>}

      {lost.length > 0 && (
        <section className="mt-10">
          <h2>Hasn&apos;t arrived</h2>
          <ul className="mt-3 border-t border-line">
            {lost.map((row) => (
              <Row key={row.member_id} row={row} actions={<Button variant="secondary" busy={busy} onClick={() => act("sorted", [row])}>Sorted<span className="sr-only"> for {row.name}</span></Button>}>
                <p>Posted {formatDay(row.posted_at!)}, reported {formatDay(row.lost_at!)}.</p>
                {row.lost_note && <p className="break-words">“{row.lost_note}”</p>}
                <p className="break-all"><a href={`mailto:${row.email}`} className="underline underline-offset-4">{row.email}</a></p>
              </Row>
            ))}
          </ul>
        </section>
      )}

      {unpaid.length > 0 && (
        <section className="mt-10">
          <h2>Waiting for payment</h2>
          <p className="mt-1 max-w-[60ch]">Check these against your Razorpay payments, and tick off everyone who has paid. Only paid envelopes go on the list below.</p>
          <ul className="mt-3 border-t border-line">
            {unpaid.map((row) => (
              <Row key={row.member_id} row={row} actions={<Button variant="secondary" busy={busy} onClick={() => act("paid", [row])}>Mark as paid<span className="sr-only"> for {row.name}</span></Button>}>
                <p className="break-all">{row.email}</p>
              </Row>
            ))}
          </ul>
          {unpaid.length > 1 && (
            <div className="mt-4">
              <Confirm trigger={<Button variant="quiet" className="-ml-2">Mark all {unpaid.length} as paid</Button>} title={`Have all ${unpaid.length} paid?`} action="Yes, all paid" dismiss="Go back" onConfirm={() => act("paid", unpaid)}>
                Check your Razorpay payments first. You can undo this for anyone you haven&apos;t posted to.
              </Confirm>
            </div>
          )}
        </section>
      )}

      {ready.length > 0 && (
        <section className="mt-10">
          <h2>To post</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild><Link href={`/club/boxes/${id}/labels`}>Print {ready.length === 1 ? "the label" : `${ready.length} labels`}</Link></Button>
            {ready.length > 1 && (
              <Confirm trigger={<Button variant="secondary">Mark all as posted</Button>} title={`Posted all ${ready.length}?`} action="Yes, all posted" dismiss="Go back" onConfirm={() => act("posted", ready)}>
                We&apos;ll email {people(ready.length)} to say it&apos;s on its way. Add any tracking numbers first.
              </Confirm>
            )}
          </div>
          <ul className="mt-4 border-t border-line">
            {ready.map((row) => (
              <Row
                key={row.member_id}
                row={row}
                actions={
                  <>
                    <Button busy={busy} onClick={() => act("posted", [row])}>Mark as posted<span className="sr-only"> for {row.name}</span></Button>
                    <Button variant="quiet" busy={busy} onClick={() => act("unpaid", [row])}>Not paid<span className="sr-only"> by {row.name}</span></Button>
                  </>
                }
              >
                {row.address ? <p className="break-words">{row.address.line1}{row.address.line2 && `, ${row.address.line2}`}, {row.address.city} {row.address.pin_code}</p> : <p>Their address has been erased.</p>}
                <Tracking key={row.tracking} boxId={id} row={row} saved={show} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      {posted.length > 0 && (
        <section className="mt-10">
          <h2>Posted</h2>
          <ul className="mt-3 border-t border-line">
            {posted.map((row) => (
              <Row key={row.member_id} row={row} actions={!row.lost_at && <Button variant="quiet" busy={busy} onClick={() => act("unposted", [row])}>Undo<span className="sr-only"> for {row.name}</span></Button>}>
                <p>Posted {formatDay(row.posted_at!)}{row.lost_at && (row.sorted_at ? ". Reported lost, now sorted" : ". Reported lost")}.</p>
                <Tracking key={row.tracking} boxId={id} row={row} saved={show} />
              </Row>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Row({ row, actions, children }: { row: PostingRow; actions: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="grid gap-x-6 gap-y-3 border-b border-line py-4 sm:grid-cols-[1fr_auto] sm:items-start">
      <div className="min-w-0">
        <h3 className="break-words">{row.name}{row.city && <span className="font-normal">, {row.city}</span>}</h3>
        {row.status !== "active" && <p>{row.status === "paused" ? "Paused" : "Cancelled"}, but paid for this one.</p>}
        {children}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </li>
  );
}

function Tracking({ boxId, row, saved }: { boxId: string; row: PostingRow; saved: (next: Posting) => void }) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(row.tracking);
  const save = useMutation({
    mutationFn: () => api<Posting>(`/my-club/boxes/${boxId}/parcels/${row.member_id}/tracking`, { method: "PUT", body: { tracking: number.trim() } }),
    onSuccess: saved,
  });
  if (!open)
    return (
      <p>
        {row.tracking && <>Tracking <strong>{row.tracking}</strong>. </>}
        <button type="button" className="min-h-9 underline underline-offset-4" onClick={() => setOpen(true)}>{row.tracking ? "Change" : "Add tracking"}<span className="sr-only"> for {row.name}</span></button>
      </p>
    );
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate(undefined, { onSuccess: () => setOpen(false) });
      }}
    >
      <TextField label="Tracking number" maxLength={60} autoCapitalize="characters" value={number} onChange={(event) => setNumber(event.target.value)} error={save.isError ? messageOf(save.error) : undefined} />
      <Button type="submit" variant="secondary" busy={save.isPending}>Save</Button>
    </form>
  );
}
