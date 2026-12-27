"use client";

import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { HiddenName, LabelLine, Parcel } from "@/components/brand/parcel";
import { ClubHeader } from "@/components/club/header";
import { Header } from "@/components/site/header";
import { returnPath } from "@/lib/return-path";

const never = () => () => {};

/** True when someone is signing in to run a mail club, so the pages carry that product's name. */
export function useClubVisitor(): boolean {
  const next = useSearchParams().get("next");
  const remembered = useSyncExternalStore(never, returnPath, () => null);
  return /^\/club(\/|$)/.test(next ?? remembered ?? "");
}

export function AuthFrame({ children }: { children: React.ReactNode }) {
  const club = useClubVisitor();
  return (
    <>
      {club ? <ClubHeader /> : <Header />}
      <main id="main" className="shell grid flex-1 items-start gap-16 pt-6 pb-20 lg:grid-cols-[1fr_1fr] lg:pt-12">
        <div className="w-full max-w-md">{children}</div>
        {!club && (
          <aside aria-hidden className="hidden rotate-1 lg:block">
            <Parcel>
              <dl className="grid gap-4">
                <LabelLine name="To">You</LabelLine>
                <LabelLine name="From"><HiddenName /></LabelLine>
                <LabelLine name="Handle with">Curiosity</LabelLine>
              </dl>
            </Parcel>
          </aside>
        )}
      </main>
    </>
  );
}
