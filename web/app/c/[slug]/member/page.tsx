import type { Metadata } from "next";
import { Suspense } from "react";
import { MadeWith } from "@/components/club/club-page";
import { MemberPage } from "@/components/club/member-page";
import { Loading } from "@/components/site/states";

export const metadata: Metadata = { title: { absolute: "Your membership" }, robots: { index: false }, referrer: "no-referrer" };

export default function Page({ params }: PageProps<"/c/[slug]/member">) {
  return (
    <>
      <div aria-hidden className="airmail h-3" />
      <main id="main" className="shell max-w-3xl flex-1 pt-8 pb-20 sm:pt-12">
        <Suspense fallback={<Loading what="your membership" />}>{params.then(({ slug }) => <MemberPage slug={slug} />)}</Suspense>
      </main>
      <MadeWith />
    </>
  );
}
