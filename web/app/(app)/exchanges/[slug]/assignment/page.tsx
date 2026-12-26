import type { Metadata } from "next";
import { Suspense } from "react";
import { AssignmentView } from "@/components/exchange/assignment-view";

export const metadata: Metadata = { title: "Who your box is for" };

export default function Page({ params, searchParams }: PageProps<"/exchanges/[slug]/assignment">) {
  return (
    <Suspense>
      {Promise.all([params, searchParams]).then(([{ slug }, { kind }]) => (
        <AssignmentView key={`${slug} ${String(kind)}`} slug={slug} kind={kind === "backup" ? "backup" : "primary"} />
      ))}
    </Suspense>
  );
}
