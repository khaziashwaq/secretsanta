"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PrivatePhoto } from "@/components/box/private-photo";
import { ApiError, api, messageOf } from "@/lib/api";
import { states, type AdminOverview, type Person } from "@/lib/catalog";
import { formatDay, formatMoment } from "@/lib/dates";
import { adminQuery } from "@/lib/queries";

const problems = { missing: "Box hasn't arrived", damaged: "Arrived damaged", unsafe: "Unsafe or offensive box", no_santa: "No sender, and no volunteer free" };
const stages = { open: "Joining", voting: "Voting", review: "Waiting to match", matched: "Sending", completed: "Finished", cancelled: "Cancelled" };
const actions: Record<string, string> = {
  address_opened: "opened their recipient's address",
  suspended: "suspended a member",
  cancelled_exchange: "cancelled an exchange",
  box_approve: "approved a box",
  box_send_back: "asked for a new box photo",
  box_keep_private: "kept a box off the wall",
  closed_report: "closed a report",
  closed_problem: "closed a problem with a box",
};

export function AdminDesk() {
  const query = useQuery(adminQuery);
  if (query.isPending) return <Loading what="the admin page" />;
  if (query.error instanceof ApiError && query.error.status === 404)
    return <><h1>This page is for administrators</h1><p className="mt-4 text-lg"><Link href="/home" className="underline underline-offset-4">Go to your home page</Link></p></>;
  if (!query.data) return <LoadProblem error={query.error} retry={() => void query.refetch()} />;
  const { data } = query;
  const waiting = data.reports.length + data.problems.length + data.boxes.length;
  return (
    <>
      <h1>Admin</h1>
      <p className="mt-4 text-lg">{waiting ? `${waiting} ${waiting === 1 ? "thing needs" : "things need"} your attention.` : "Nothing needs your attention."}</p>
      {data.emails_failed > 0 && <Notice tone="problem" className="mt-5">{data.emails_failed} emails couldn&apos;t be sent. Check your email provider.</Notice>}

      {data.problems.length > 0 && (
        <section className="mt-10">
          <h2>Problems with boxes</h2>
          <ul className="mt-4 grid gap-4">
            {data.problems.map((item) => (
              <Case key={item.id} url={`/admin/problems/${item.id}/resolve`} choices={{ find_backup: "Find a backup sender", close: "Close without another box" }}>
                <h3>{problems[item.kind]}</h3>
                <p><Who person={item.person} /> in <Exchange name={item.exchange_name} slug={item.exchange_slug} />, {formatDay(item.created_at)}</p>
                {item.details && <p className="break-words">“{item.details}”</p>}
              </Case>
            ))}
          </ul>
        </section>
      )}
      {data.boxes.length > 0 && (
        <section className="mt-10">
          <h2>Boxes to check</h2>
          <p className="mt-2 max-w-[62ch] text-mute">Look for a real, packed box with no faces, names, addresses or phone numbers. A public photo goes on the wall only after you approve it and the box arrives.</p>
          <ul className="mt-4 grid items-start gap-4 md:grid-cols-2">
            {data.boxes.map((item) => <BoxCheck key={item.id} box={item} />)}
          </ul>
        </section>
      )}
      {data.reports.length > 0 && (
        <section className="mt-10">
          <h2>Reports</h2>
          <ul className="mt-4 grid gap-4">
            {data.reports.map((item) => (
              <Case
                key={item.id}
                url={`/admin/reports/${item.id}/resolve`}
                choices={item.exchange_slug ? { close: "Close, nothing to do", cancel_exchange: "Cancel the exchange" } : { close: "Close, nothing to do", suspend_person: "Suspend this person" }}
              >
                <h3>{item.exchange_slug && item.exchange_name ? <Exchange name={item.exchange_name} slug={item.exchange_slug} /> : <Who person={item.person} />}</h3>
                <p>Reported by <Who person={item.reporter} />, {formatDay(item.created_at)}</p>
                <p className="break-words">“{item.details}”</p>
              </Case>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12">
        <h2>So far</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
          <Figure name="Members">{data.members}</Figure>
          <Figure name="New this week">{data.new_members_this_week}</Figure>
          <Figure name="Boxes sent">{data.gifts_sent}</Figure>
          <Figure name="Boxes received">{data.gifts_received}</Figure>
        </dl>
        <p className="mt-4 text-mute">{data.emails_waiting ? `${data.emails_waiting} emails waiting to go out.` : "No emails waiting."}</p>
      </section>

      <section className="mt-12">
        <h2>Running exchanges</h2>
        {data.exchanges.length === 0 && <p className="mt-3">None right now.</p>}
        <ul className="mt-3">
          {data.exchanges.map((item) => (
            <li key={item.slug} className="border-b border-line py-3">
              <p className="font-semibold break-words">{item.is_private ? `${item.name} (private)` : <Exchange name={item.name} slug={item.slug} />}</p>
              <p className="text-mute">
                {stages[item.status]}, {item.people} {item.people === 1 ? "person" : "people"}
                {item.status === "matched" && `, ${item.gifts_sent} sent, ${item.gifts_received} received`}
              </p>
              {item.failed_matches > 0 && <p className="text-berry">Matching has failed {item.failed_matches} {item.failed_matches === 1 ? "time" : "times"}.</p>}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2>Recent record</h2>
        {data.audit.length === 0 && <p className="mt-3">Nothing yet.</p>}
        <ul className="mt-3">
          {data.audit.map((row, i) => (
            <li key={i} className="border-b border-line py-2.5 break-words">
              <strong>{row.who}</strong> {actions[row.action] ?? row.action}, {formatMoment(row.created_at)}.
              {row.reason && <span className="block text-mute">{row.reason}</span>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Figure({ name, children }: { name: string; children: number }) {
  return <div className="flex flex-col-reverse"><dt className="text-mute">{name}</dt><dd className="wide text-3xl font-bold text-forest tabular-nums">{children}</dd></div>;
}

function Who({ person }: { person: Person | null }) {
  if (!person) return "someone who has left";
  return <Link href={`/people/${person.username}`} className="underline underline-offset-4">{person.display_name}</Link>;
}

function Exchange({ name, slug }: { name: string; slug: string }) {
  return <Link href={`/exchanges/${slug}`} className="underline underline-offset-4">{name}</Link>;
}

function BoxCheck({ box }: { box: AdminOverview["boxes"][number] }) {
  const queries = useQueryClient();
  const url = `/admin/boxes/${box.id}/review`;
  const review = useMutation({
    mutationFn: (action: "approve" | "send_back" | "keep_private") => api(url, { method: "POST", body: { action } }),
    onSuccess: () => queries.setQueryData(adminQuery.queryKey, (old: AdminOverview | undefined) => old && without(old, url)),
    onSettled: () => queries.invalidateQueries({ queryKey: adminQuery.queryKey }),
  });
  return (
    <li className="grid gap-3 rounded-sm border-l-4 border-kraft bg-paper px-5 py-4">
      <PrivatePhoto id={box.id} version={box.packed_at} alt={`Box packed by ${box.person?.display_name ?? "someone who has left"}`} />
      <h3 className="break-words">{box.city}, {states[box.state_code]}</h3>
      <p><Who person={box.person} /> in <Exchange name={box.exchange_name} slug={box.exchange_slug} />. {box.is_public ? "Wants it on the wall." : "Private."}</p>
      {box.clue && <p className="break-words">“{box.clue}”</p>}
      {review.isError && <Notice tone="problem" live>{messageOf(review.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button busy={review.isPending} onClick={() => review.mutate("approve")}>Approve</Button>
        {box.is_public && <Button variant="secondary" busy={review.isPending} onClick={() => review.mutate("keep_private")}>Keep off the wall</Button>}
        {box.can_send_back && <Button variant="secondary" busy={review.isPending} onClick={() => review.mutate("send_back")}>Ask for a new photo</Button>}
      </div>
    </li>
  );
}

function Case({ url, choices, children }: { url: string; choices: Record<string, string>; children: React.ReactNode }) {
  const queries = useQueryClient();
  const [action, setAction] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const resolve = useMutation({
    mutationFn: () => api(url, { method: "POST", body: { action, reason } }),
    onSuccess: () => queries.setQueryData(adminQuery.queryKey, (old: AdminOverview | undefined) => old && without(old, url)),
    onSettled: () => queries.invalidateQueries({ queryKey: adminQuery.queryKey }),
  });
  return (
    <li className="grid gap-4 rounded-sm border-l-4 border-berry bg-paper px-5 py-4">
      <div className="grid gap-1">{children}</div>
      <form
        method="post"
        noValidate
        className="grid max-w-md gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (action && reason.trim().length >= 5 && !resolve.isPending) resolve.mutate();
        }}
      >
        <SelectField label="What to do" value={action} onChange={(e) => setAction(e.target.value)} error={tried && !action ? "Choose what to do." : undefined}>
          <option value="">Choose one</option>
          {Object.entries(choices).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </SelectField>
        <TextField label="Reason" hint="Kept in the record." maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={tried && reason.trim().length < 5 ? "Say why, in a few words." : undefined} />
        {resolve.isError && <Notice tone="problem" live>{messageOf(resolve.error)}</Notice>}
        <Button type="submit" className="justify-self-start" busy={resolve.isPending}>Confirm</Button>
      </form>
    </li>
  );
}

const without = (old: AdminOverview, url: string): AdminOverview => ({
  ...old,
  reports: old.reports.filter((item) => !url.includes(item.id)),
  boxes: old.boxes.filter((item) => !url.includes(item.id)),
  problems: old.problems.filter((item) => !url.includes(item.id)),
});
