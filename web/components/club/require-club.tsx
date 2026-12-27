"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { ResendVerification } from "@/components/account/resend-verification";
import { LoadProblem, Loading } from "@/components/site/states";
import { Notice } from "@/components/ui/notice";
import { clubBrand } from "@/config/brand";
import { ApiError } from "@/lib/api";
import { myClubQuery, type MyClub } from "@/lib/club";
import { meQuery } from "@/lib/queries";
import { StartClub } from "./club-form";

/** Every page under /club needs a club, so someone without one is asked to make it first. */
export function RequireClub({ children }: { children: React.ReactNode }) {
  const club = useQuery(myClubQuery);
  const path = usePathname();
  if (club.error instanceof ApiError && club.error.code === "email_not_verified") return <ConfirmFirst />;
  if (club.isPending) return <Loading what="your club" />;
  if (club.isError) return <LoadProblem error={club.error} retry={() => void club.refetch()} />;
  if (!club.data) return <StartClub key={path} />;
  return (
    <>
      {club.data.is_hidden && (
        <Notice tone="problem" className="mb-6 print:hidden">Your page has been taken offline by an administrator. Write to {clubBrand.name} to sort it out.</Notice>
      )}
      {children}
    </>
  );
}

/** Only for use inside RequireClub, where the club has already loaded. */
export function useMyClub(): MyClub {
  return useQuery(myClubQuery).data!;
}

function ConfirmFirst() {
  const me = useQuery(meQuery);
  return (
    <>
      <h1>Confirm your email first</h1>
      <p className="mt-4 text-lg">Open the link we sent{me.data && <> to <strong className="break-all">{me.data.email}</strong></>}, then come back here.</p>
      {me.data && <div className="mt-6"><ResendVerification email={me.data.email} /></div>}
    </>
  );
}
