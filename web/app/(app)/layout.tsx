import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireSession } from "@/components/account/require-session";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";

export const metadata: Metadata = { robots: { index: false } };

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header memberArea />
      <main id="main" className="shell max-w-3xl flex-1 pt-6 pb-20">
        <Suspense>
          <RequireSession>{children}</RequireSession>
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
