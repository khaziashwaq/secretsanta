"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { rememberReturnPath } from "@/lib/return-path";
import { useSession } from "@/lib/use-session";

/** Remembers where they were going, so confirming an email leads back to setting up the club. */
export function StartButton() {
  const { status } = useSession();
  const member = status === "signed_in";
  return (
    <Button asChild>
      <Link href={member ? "/club" : "/register"} onClick={() => !member && rememberReturnPath("/club")}>{member ? "Go to your club" : "Set up your club"}</Link>
    </Button>
  );
}
