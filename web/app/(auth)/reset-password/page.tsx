import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPassword } from "@/components/account/reset-password";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}
