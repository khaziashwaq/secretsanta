"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { ApiError, api, messageOf } from "@/lib/api";
import { returnPath } from "@/lib/return-path";
import { useLinkToken } from "@/lib/use-link-token";
import { useClubVisitor } from "./auth-frame";

/** Asks for a click, because some email scanners open links and would use them up. */
export function VerifyEmail() {
  const token = useLinkToken();
  const club = useClubVisitor();
  const queries = useQueryClient();
  const confirm = useMutation({
    mutationFn: () => api("/auth/verify-email", { method: "POST", body: { token } }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["me"] }),
  });
  const code = confirm.error instanceof ApiError ? confirm.error.code : null;

  if (confirm.isSuccess || code === "link_used")
    return (
      <div role="status">
        <h1>{confirm.isSuccess ? "Your email is confirmed" : "This link has already been used"}</h1>
        <p className="mt-4 text-lg">
          {confirm.isSuccess ? (club ? "Next, log in and set up your club." : "Next, add a delivery address and a little about yourself.") : "Your email is most likely confirmed. Log in to check."}
        </p>
        <Button asChild className="mt-6"><Link href={`/login?next=${encodeURIComponent(returnPath() ?? "/home")}`}>Continue</Link></Button>
      </div>
    );

  if (token === null || code === "link_expired" || code === "link_invalid")
    return (
      <>
        <h1>{code === "link_expired" ? "This link has expired" : "This link isn't valid"}</h1>
        <p className="mt-4 text-lg">Log in and we&apos;ll send you a new one. If you copied the link, check that you got all of it.</p>
        <Button asChild className="mt-6"><Link href="/home">Log in</Link></Button>
      </>
    );

  return (
    <>
      <h1>Confirm your email</h1>
      <p className="mt-4 text-lg">One click and you&apos;re done.</p>
      {confirm.isError && <Notice tone="problem" live className="mt-5">{messageOf(confirm.error)}</Notice>}
      <Button className="mt-6" busy={confirm.isPending || token === undefined} onClick={() => confirm.mutate()}>
        {confirm.isPending ? "Confirming" : "Confirm email"}
      </Button>
    </>
  );
}
