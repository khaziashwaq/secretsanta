import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicProfileView } from "@/components/account/public-profile";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default function PersonPage({ params }: PageProps<"/people/[username]">) {
  return (
    <div className="shell max-w-3xl pt-6">
      <Suspense>{params.then(({ username }) => <PublicProfileView username={username} />)}</Suspense>
    </div>
  );
}
