"use client";

import { useQuery } from "@tanstack/react-query";
import { Avatar } from "@/components/brand/avatar";
import { LoadProblem, Loading } from "@/components/site/states";
import { ApiError, api } from "@/lib/api";
import { interests, states, type PublicProfile } from "@/lib/catalog";
import { BlockPerson } from "./blocking";

export function PublicProfileView({ username }: { username: string }) {
  const query = useQuery({
    queryKey: ["people", username],
    queryFn: () => api<PublicProfile>(`/users/${encodeURIComponent(username)}`),
  });
  if (query.isPending) return <Loading what="profile" />;
  if (query.error instanceof ApiError && query.error.status === 404)
    return (
      <>
        <h1>We couldn&apos;t find that person</h1>
        <p className="mt-4 text-lg">The username may have changed, or the account may be gone.</p>
      </>
    );
  if (query.isError) return <LoadProblem error={query.error} retry={() => void query.refetch()} />;
  const person = query.data;
  const place = [person.city, person.state_code && states[person.state_code]].filter(Boolean).join(", ");
  return (
    <>
      <div className="flex items-center gap-5">
        <Avatar name={person.avatar_key} className="size-24 shrink-0" />
        <div className="min-w-0">
          <h1 className="break-words sm:text-4xl">{person.display_name}</h1>
          <p className="mt-1 text-lg text-mute">@{person.username}</p>
          {place && <p>{place}</p>}
        </div>
      </div>
      {person.interests.length > 0 && (
        <section className="mt-8">
          <h2>Interests</h2>
          <p className="mt-2 text-lg">{person.interests.map((key) => interests[key]).join(", ")}</p>
        </section>
      )}
      <section className="mt-8">
        <h2>Boxes</h2>
        <p className="mt-2 text-lg">
          {person.boxes_sent === 0 ? "None sent yet." : `${person.boxes_sent} sent and received.`}
          {person.boxes_missed > 0 && ` ${person.boxes_missed} never sent.`}
        </p>
      </section>
      <BlockPerson person={person} />
    </>
  );
}
