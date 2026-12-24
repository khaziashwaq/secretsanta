import type { Metadata } from "next";
import { Suspense } from "react";
import { AssignmentView } from "@/components/exchange/assignment-view";

export const metadata: Metadata = { title: "Your parcel" };

export default function Page({ params }: PageProps<"/exchanges/[slug]/assignment">) {
  return <Suspense>{params.then(({ slug }) => <AssignmentView key={slug} slug={slug} />)}</Suspense>;
}
