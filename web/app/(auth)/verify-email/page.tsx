import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmail } from "@/components/account/verify-email";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
