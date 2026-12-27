"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import { clubMembersQuery } from "@/lib/club";
import { formatDay } from "@/lib/dates";
import { CopyButton } from "./dashboard";
import { useMyClub } from "./require-club";

const statusNames = { active: "Active", paused: "Paused", cancelled: "Cancelled" };

export function Members() {
  const club = useMyClub();
  const queries = useQueryClient();
  const members = useQuery(clubMembersQuery);
  const [search, setSearch] = useState("");
  const remove = useMutation({
    mutationFn: (id: string) => api(`/my-club/members/${id}`, { method: "DELETE" }),
    onSettled: () => queries.invalidateQueries({ queryKey: ["my-club"] }),
  });
  if (members.isPending) return <Loading what="your members" />;
  if (members.isError) return <LoadProblem error={members.error} retry={() => void members.refetch()} />;
  const words = search.trim().toLowerCase();
  const shown = members.data.filter((member) => `${member.name} ${member.email} ${member.city}`.toLowerCase().includes(words));

  return (
    <>
      <h1>Members</h1>
      {members.data.length === 0 ? (
        <>
          <p className="mt-4 max-w-[56ch] text-lg">Nobody yet. People join from your page, so share its link wherever you already talk to them.</p>
          <CopyButton className="mt-5" text={`${window.location.origin}/c/${club.slug}`} label="Copy your page's link" />
        </>
      ) : (
        <>
          <p className="mt-4 text-lg">{club.active_members} active of {members.data.length}. They change their own address, pause and cancel, and we email you when they do.</p>
          {members.data.length > 8 && <div className="mt-5 max-w-md"><TextField label="Find someone" type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></div>}
          {remove.isError && <Notice tone="problem" live className="mt-4">{messageOf(remove.error)}</Notice>}
          <ul className="mt-6 border-t border-line">
            {shown.map((member) => (
              <li key={member.id} className="grid gap-x-6 border-b border-line py-4 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <h2 className="text-xl break-words sm:text-xl">{member.name}{member.status !== "active" && <span className="ml-2 rounded-full bg-gold-soft px-3 py-0.5 text-base font-medium">{statusNames[member.status]}</span>}</h2>
                  <p className="break-all">{member.email}</p>
                  <p>{member.city && `${member.city}. `}Joined {formatDay(member.joined_at)}. {member.boxes_paid === 1 ? "1 box paid" : `${member.boxes_paid} boxes paid`}.</p>
                </div>
                <Confirm trigger={<Button variant="quiet" className="-ml-2 justify-self-start sm:ml-0">Remove<span className="sr-only"> {member.name}</span></Button>} title={`Remove ${member.name}?`} action="Remove member" onConfirm={() => remove.mutate(member.id)}>
                  This erases their details and their history with your club. If they pay automatically, stop that in Razorpay too.
                </Confirm>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="mt-4">Nobody matches that.</p>}
        </>
      )}
    </>
  );
}
