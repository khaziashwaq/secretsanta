import type { Metadata } from "next";
import { Suspense } from "react";
import { EditBox } from "@/components/club/box-form";
import { Loading } from "@/components/site/states";

export const metadata: Metadata = { title: "Edit box" };

export default function Page({ params }: PageProps<"/club/boxes/[id]">) {
  return <Suspense fallback={<Loading what="this box" />}>{params.then(({ id }) => <EditBox key={id} id={id} />)}</Suspense>;
}
