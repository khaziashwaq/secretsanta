"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { myBoxesQuery, type MyBox } from "@/lib/club";
import { clubBrand } from "@/config/brand";
import { formatDay } from "@/lib/dates";
import { MyPhoto } from "./my-photo";
import { useMyClub } from "./require-club";

export function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <Button
      variant="secondary"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("done");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 2500);
      }}
    >
      {state === "done" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Couldn't copy" : label}</span>
    </Button>
  );
}

export function Dashboard() {
  const club = useMyClub();
  const boxes = useQuery(myBoxesQuery);
  if (boxes.isPending) return <Loading what="your boxes" />;
  if (boxes.isError) return <LoadProblem error={boxes.error} retry={() => void boxes.refetch()} />;
  const current = boxes.data.find((box) => box.state === "current");
  const upcoming = boxes.data.filter((box) => box.state === "upcoming").reverse();
  const past = boxes.data.filter((box) => box.state === "past");
  // After orders close there is still a pile to post, so the last closed box stays on top until that's done.
  const toPost = past.filter((box) => box.posted < box.paid);
  const settled = past.filter((box) => !toPost.includes(box));
  const lost = boxes.data.filter((box) => box.lost > 0);
  const address = `${window.location.origin}/c/${club.slug}`;
  const missing = [!club.lost_policy && "lost mail", !club.refund_policy && "refunds"].filter(Boolean).join(" and ");

  return (
    <>
      <h1 className="break-words">{club.name}</h1>
      <p className="mt-2 text-lg">{club.active_members === 1 ? "1 active member" : `${club.active_members} active members`}</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-paper p-4 sm:px-5">
        <div className="min-w-0 grow basis-60">
          <p className="font-semibold">Your page. Put this link in your Instagram bio once.</p>
          <p><Link href={`/c/${club.slug}`} className="inline-block max-w-full py-1 break-all underline underline-offset-4">{address}</Link></p>
        </div>
        <CopyButton text={address} label="Copy link" />
      </div>

      <div className="mt-5 grid gap-3">
        {club.plan_payment_url && (
          <Notice className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:px-5">
            <div className="max-w-[58ch]">
              <p className="font-semibold">Your club has outgrown the free plan</p>
              <p>{clubBrand.name} is free for up to {clubBrand.freeMembers} active members, then {clubBrand.planPrice}. When you pay, give your club&apos;s link name, <strong className="break-all">{club.slug}</strong>. We switch you over by hand, so this message can stay up for a day or so.</p>
            </div>
            <Button asChild><a href={club.plan_payment_url} target="_blank" rel="noreferrer">Upgrade for {clubBrand.planPrice}</a></Button>
          </Notice>
        )}
        {lost.map((box) => (
          <Notice key={box.id} tone="problem">
            {box.lost === 1 ? "1 person says" : `${box.lost} people say`} {box.title} hasn&apos;t arrived.{" "}
            <Link href={`/club/boxes/${box.id}/post`} className="font-semibold underline">See who</Link>
          </Notice>
        ))}
        {missing && <Notice>Your page has no rule for {missing} yet, and it tells visitors so. <Link href="/club/settings" className="font-semibold underline">Add your rules</Link></Notice>}
      </div>

      {toPost.map((box) => <BigBox key={box.id} box={box} heading="Ready to post" />)}
      {current ? (
        <BigBox box={current} heading="Open for orders" />
      ) : (
        <section className="mt-10 rounded-2xl border-2 border-dashed border-kraft-deep p-6 sm:p-8">
          <h2>{boxes.data.length ? "Nothing is open for orders" : "Add your first box"}</h2>
          <p className="mt-2 max-w-[56ch]">{boxes.data.length ? "Your page says the next box is being made. Add it and the page changes straight away." : "Give it a name, a closing day and a few photos. Your page and a month of posts come from that."}</p>
          <Button asChild className="mt-5"><Link href="/club/boxes/new">Add a box</Link></Button>
        </section>
      )}

      {current && (
        <section className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Coming next</h2>
            <Button asChild variant="secondary"><Link href="/club/boxes/new">Add a box</Link></Button>
          </div>
          {upcoming.length ? <BoxList boxes={upcoming} /> : <p className="mt-2 max-w-[60ch]">Add the next box now, and your page moves to it by itself after {formatDay(current.closes_on)}.</p>}
        </section>
      )}
      {settled.length > 0 && (
        <section className="mt-12">
          <h2>Past boxes</h2>
          <BoxList boxes={settled} />
        </section>
      )}
    </>
  );
}

function BigBox({ box, heading }: { box: MyBox; heading: string }) {
  return (
    <section className="mt-10">
      <h2>{heading}</h2>
      <div className="mt-4 grid gap-5 rounded-2xl border border-line bg-paper p-4 sm:grid-cols-[13rem_1fr] sm:p-5">
        {box.photos[0] ? (
          <MyPhoto id={box.photos[0].id} alt="" className="aspect-[4/3] rounded-sm sm:aspect-square" />
        ) : (
          <Link href={`/club/boxes/${box.id}`} className="grid min-h-28 place-content-center rounded-sm bg-gold-soft p-4 text-center font-semibold underline underline-offset-4">Add photos</Link>
        )}
        <div className="min-w-0">
          <h3 className="text-2xl break-words">{box.title}</h3>
          <p className="mt-1">{box.state === "past" ? "Orders closed" : "Orders close"} on {formatDay(box.closes_on)}. Post from {formatDay(box.posts_on)}.</p>
          <p className="mt-1">{box.paid} paid, {box.posted} posted</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild><Link href={`/club/boxes/${box.id}/post`}>Posting day</Link></Button>
            <Button asChild variant="secondary"><Link href={`/club/boxes/${box.id}/content`}>Posts to share</Link></Button>
            <Button asChild variant="quiet"><Link href={`/club/boxes/${box.id}`}>Edit</Link></Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function BoxList({ boxes }: { boxes: MyBox[] }) {
  return (
    <ul className="mt-4 border-t border-line">
      {boxes.map((box) => (
        <li key={box.id} className="flex flex-wrap items-center justify-between gap-x-6 border-b border-line py-3">
          <div className="min-w-0">
            <h3 className="break-words">{box.title}</h3>
            <p>{box.state === "past" ? `Closed ${formatDay(box.closes_on)}, ${box.posted} posted` : `Closes ${formatDay(box.closes_on)}`}</p>
          </div>
          <p className="flex gap-5 [&_a]:py-2 [&_a]:underline [&_a]:underline-offset-4">
            <Link href={`/club/boxes/${box.id}/post`}>Posting<span className="sr-only"> for {box.title}</span></Link>
            <Link href={`/club/boxes/${box.id}/content`}>Posts<span className="sr-only"> for {box.title}</span></Link>
            <Link href={`/club/boxes/${box.id}`}>Edit<span className="sr-only"> {box.title}</span></Link>
          </p>
        </li>
      ))}
    </ul>
  );
}
