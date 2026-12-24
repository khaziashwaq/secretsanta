"use client";

import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";

export function ResendVerification({ email }: { email: string }) {
  const resend = useMutation({
    mutationFn: () => api("/auth/resend-verification", { method: "POST", body: { email } }),
  });
  if (resend.isSuccess) return <Notice tone="success" live>If that account still needs confirming, a new link is on its way.</Notice>;
  return (
    <div className="grid justify-items-start gap-3">
      {resend.isError && <Notice tone="problem" live>{messageOf(resend.error)}</Notice>}
      <Button variant="secondary" busy={resend.isPending} onClick={() => resend.mutate()}>Send a new link</Button>
    </div>
  );
}
