import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentKitPage } from "@/components/club/content-kit";
import { Loading } from "@/components/site/states";

export const metadata: Metadata = { title: "Posts" };

export default function Page({ params }: PageProps<"/club/boxes/[id]/content">) {
  return <Suspense fallback={<Loading what="this box" />}>{params.then(({ id }) => <ContentKitPage key={id} id={id} />)}</Suspense>;
}
