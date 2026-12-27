import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireSession } from "@/components/account/require-session";
import { ClubHeader } from "@/components/club/header";
import { RequireClub } from "@/components/club/require-club";
import { clubBrand } from "@/config/brand";

export const metadata: Metadata = {
  title: { default: clubBrand.name, template: `%s | ${clubBrand.name}` },
  robots: { index: false },
};

export default function ClubLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense><ClubHeader owner /></Suspense>
      <main id="main" className="shell max-w-4xl flex-1 pt-6 pb-20 print:max-w-none print:p-0">
        <Suspense>
          <RequireSession>
            <RequireClub>{children}</RequireClub>
          </RequireSession>
        </Suspense>
      </main>
    </>
  );
}
