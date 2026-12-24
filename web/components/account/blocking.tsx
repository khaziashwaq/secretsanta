"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar } from "@/components/brand/avatar";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import type { Person } from "@/lib/catalog";
import { blocksQuery, meQuery } from "@/lib/queries";
import { useSession } from "@/lib/use-session";
import { ReportButton } from "./report";

function useBlocking(username: string) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: (block: boolean) => api(`/users/${encodeURIComponent(username)}/block`, { method: block ? "POST" : "DELETE" }),
    onSettled: () => queries.invalidateQueries({ queryKey: blocksQuery.queryKey }),
  });
}

/** On someone's profile. Shown only to other members. */
export function BlockPerson({ person }: { person: Person }) {
  const signedIn = useSession().status === "signed_in";
  const me = useQuery({ ...meQuery, enabled: signedIn });
  const blocks = useQuery({ ...blocksQuery, enabled: signedIn });
  const change = useBlocking(person.username);
  if (!signedIn || !me.data || !blocks.data || me.data.username === person.username) return null;
  const blocked = blocks.data.some((other) => other.username === person.username);
  return (
    <section className="mt-12 grid justify-items-start gap-3 border-t border-line pt-6">
      {change.isError && <Notice tone="problem" live>{messageOf(change.error)}</Notice>}
      {blocked ? (
        <>
          <p role="status">You&apos;ve blocked {person.display_name}. You won&apos;t be matched with each other.</p>
          <Button variant="secondary" busy={change.isPending} onClick={() => change.mutate(false)}>Unblock</Button>
        </>
      ) : (
        <Confirm
          trigger={<Button variant="quiet" className="-ml-2 text-berry" busy={change.isPending}>Block this person</Button>}
          title={`Block ${person.display_name}?`}
          action="Block"
          dismiss="Cancel"
          onConfirm={() => change.mutate(true)}
        >
          You won&apos;t be matched with each other. If you already are, we&apos;ll change it if we can. They won&apos;t be told.
        </Confirm>
      )}
      <ReportButton about={{ username: person.username }}>Report this person</ReportButton>
    </section>
  );
}

export function BlockedPeople() {
  const blocks = useQuery(blocksQuery);
  if (!blocks.data?.length) return null;
  return (
    <section className="mt-10">
      <h2>People you&apos;ve blocked</h2>
      <p className="mt-1">You&apos;re never matched with each other.</p>
      <ul className="mt-3 max-w-md">
        {blocks.data.map((person) => <Blocked key={person.username} person={person} />)}
      </ul>
    </section>
  );
}

function Blocked({ person }: { person: Person }) {
  const change = useBlocking(person.username);
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-line py-2">
      <Avatar name={person.avatar_key} className="size-11 shrink-0" />
      <span className="min-w-0 flex-1 font-semibold break-words">{person.display_name}</span>
      <Button variant="quiet" busy={change.isPending} onClick={() => change.mutate(false)}>Unblock<span className="sr-only"> {person.display_name}</span></Button>
      {change.isError && <Notice tone="problem" live className="w-full">{messageOf(change.error)}</Notice>}
    </li>
  );
}
