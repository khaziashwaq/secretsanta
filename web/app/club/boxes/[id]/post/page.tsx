import type { Metadata } from "next";
import { Suspense } from "react";
import { PostingDay } from "@/components/club/posting-day";
import { Loading } from "@/components/site/states";

export const metadata: Metadata = { title: "Posting day" };

export default function Page({ params }: PageProps<"/club/boxes/[id]/post">) {
  return <Suspense fallback={<Loading what="this box" />}>{params.then(({ id }) => <PostingDay key={id} id={id} />)}</Suspense>;
}
