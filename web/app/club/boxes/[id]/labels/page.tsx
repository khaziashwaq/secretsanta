import type { Metadata } from "next";
import { Suspense } from "react";
import { Labels } from "@/components/club/labels";
import { Loading } from "@/components/site/states";

export const metadata: Metadata = { title: "Labels" };

export default function Page({ params }: PageProps<"/club/boxes/[id]/labels">) {
  return <Suspense fallback={<Loading what="this box" />}>{params.then(({ id }) => <Labels key={id} id={id} />)}</Suspense>;
}
