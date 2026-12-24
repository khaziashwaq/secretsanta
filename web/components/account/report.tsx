"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ApiError, api, messageOf } from "@/lib/api";
import { useSession } from "@/lib/use-session";

type Props = { about: { username: string } | { exchange_slug: string }; children: string };

/** Tells the administrators about a person or an exchange. Shown only to members. */
export function ReportButton({ about, children }: Props) {
  const signedIn = useSession().status === "signed_in";
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState("");
  const send = useMutation({ mutationFn: () => api("/reports", { method: "POST", body: { ...about, details } }) });
  if (!signedIn) return null;
  if (send.isSuccess) return <p role="status">Thank you. We&apos;ll look into it. They won&apos;t be told who reported it.</p>;
  if (!open) return <Button variant="quiet" className="-ml-2 text-berry" onClick={() => setOpen(true)}>{children}</Button>;
  const wrong = send.error instanceof ApiError ? send.error.fields?.details : undefined;
  return (
    <form
      method="post"
      noValidate
      className="grid w-full max-w-xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!send.isPending) send.mutate();
      }}
    >
      <TextAreaField label="What happened?" rows={4} maxLength={1000} hint="Only our administrators will see this." value={details} onChange={(e) => setDetails(e.target.value)} error={wrong && "Tell us a little more."} />
      {send.isError && !wrong && <Notice tone="problem" live>{messageOf(send.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={send.isPending}>Send report</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
