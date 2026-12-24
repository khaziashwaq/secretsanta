"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { addressesQuery, meQuery, wishlistQuery } from "@/lib/queries";
import { MyExchanges } from "@/components/exchange/my-exchanges";
import { IDEAS_NEEDED } from "@/components/wishlist/wishlist-editor";
import { News } from "./news";
import { ResendVerification } from "./resend-verification";

export function MemberHome() {
  const me = useQuery(meQuery);
  const addresses = useQuery(addressesQuery);
  const wishlist = useQuery(wishlistQuery);
  if (me.isPending || addresses.isPending || wishlist.isPending) return <Loading what="your home page" />;
  if (me.isError) return <LoadProblem error={me.error} retry={() => void me.refetch()} />;
  if (addresses.isError) return <LoadProblem error={addresses.error} retry={() => void addresses.refetch()} />;
  if (wishlist.isError) return <LoadProblem error={wishlist.error} retry={() => void wishlist.refetch()} />;

  const steps = [
    {
      done: me.data.email_verified,
      title: "Confirm your email",
      detail: `Open the link we sent to ${me.data.email}.`,
      action: <ResendVerification email={me.data.email} />,
    },
    {
      done: me.data.interests.length > 0 && me.data.state_code !== null,
      title: "Tell people a little about you",
      detail: "Your state and a few interests give a stranger something to go on.",
      action: <Button asChild><Link href="/profile">Edit your profile</Link></Button>,
    },
    {
      done: wishlist.data.items.length >= IDEAS_NEEDED,
      title: "Make a wishlist",
      detail: "Three ideas or more. Only the person choosing your gift will see them.",
      action: <Button asChild><Link href="/wishlist">Make a wishlist</Link></Button>,
    },
    {
      done: addresses.data.length > 0,
      title: "Add a delivery address",
      detail: "It's encrypted, and it never appears on your profile.",
      action: <Button asChild><Link href="/addresses">Add an address</Link></Button>,
    },
  ];
  const next = steps.findIndex((step) => !step.done);

  return (
    <>
      <h1 className="break-words">Hello, {me.data.display_name}</h1>
      <p className="mt-4 text-lg">
        {next === -1 ? "You're all set." : "A few things to do before your first exchange."}
      </p>
      {me.data.is_admin && <p className="mt-3"><Link href="/admin" className="font-semibold underline underline-offset-4">Go to the admin page</Link></p>}
      <News />
      {next !== -1 && <ol className="mt-8 border-t border-line">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-4 border-b border-line py-5">
            {step.done ? <Check className="mt-0.5 shrink-0 text-forest" aria-hidden /> : <Circle className="mt-0.5 shrink-0 text-field" aria-hidden />}
            <div>
              <h2 className="text-xl sm:text-xl">
                {step.title}
                {step.done && <span className="sr-only"> (done)</span>}
              </h2>
              {!step.done && <p className="mt-1 break-words text-mute">{step.detail}</p>}
              {i === next && <div className="mt-4">{step.action}</div>}
            </div>
          </li>
        ))}
      </ol>}
      <MyExchanges />
    </>
  );
}
