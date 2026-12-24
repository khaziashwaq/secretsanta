import type { Metadata } from "next";
import { Suspense } from "react";
import { EditExchange } from "@/components/exchange/edit-form";

export const metadata: Metadata = { title: "Edit exchange" };

export default function Page({ params }: PageProps<"/exchanges/[slug]/edit">) {
  return <Suspense>{params.then(({ slug }) => <EditExchange key={slug} slug={slug} />)}</Suspense>;
}
