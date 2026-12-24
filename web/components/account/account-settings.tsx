"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, forgetSession, logOut, messageOf } from "@/lib/api";
import { passwordSchema, showErrors } from "@/lib/forms";
import { meQuery } from "@/lib/queries";
import { BlockedPeople } from "./blocking";
import { ResendVerification } from "./resend-verification";

// Next.js keeps recent pages alive in memory, so leaving an account always reloads the page.
const leave = (path: string) => window.location.assign(path);

export function AccountSettings() {
  const me = useQuery(meQuery);
  const out = useMutation({ mutationFn: logOut, onSuccess: () => leave("/") });
  if (me.isPending) return <Loading what="your account" />;
  if (me.isError) return <LoadProblem error={me.error} retry={() => void me.refetch()} />;
  return (
    <>
      <h1>Your account</h1>
      <section className="mt-8">
        <h2>Email</h2>
        <p className="mt-2 text-lg break-all">{me.data.email}</p>
        {me.data.email_verified ? (
          <p className="text-mute">Confirmed</p>
        ) : (
          <div className="mt-3 grid justify-items-start gap-3">
            <p>Not confirmed yet. You&apos;ll need this before joining an exchange.</p>
            <ResendVerification email={me.data.email} />
          </div>
        )}
      </section>
      <section className="mt-10">
        <h2>Password</h2>
        <p className="mt-2">
          <Link href="/forgot-password" className="underline underline-offset-4">Get a link to change your password</Link>
        </p>
      </section>
      <section className="mt-10 grid justify-items-start gap-3">
        <h2>Log out</h2>
        <p>This logs you out in this browser.</p>
        {out.isError && <Notice tone="problem" live>{messageOf(out.error)}</Notice>}
        <Button variant="secondary" busy={out.isPending} onClick={() => out.mutate()}>Log out</Button>
      </section>
      <BlockedPeople />
      <DeleteAccount />
    </>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { password: "" } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (body) => {
    setProblem(null);
    try {
      await api("/users/me/delete", { method: "POST", body });
      forgetSession();
      leave("/");
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  return (
    <section className="mt-12 border-t border-line pt-8">
      <h2>Delete your account</h2>
      <p className="mt-2 max-w-[60ch]">This erases your email, profile, wishlist and addresses straight away, and takes you out of your exchanges. It can&apos;t be undone.</p>
      {open ? (
        <form method="post" onSubmit={submit} noValidate className="mt-5 grid max-w-md gap-5">
          {problem && <Notice tone="problem" live>{problem}</Notice>}
          <PasswordField label="Enter your password to confirm" autoComplete="current-password" autoFocus error={errors.password?.message} {...form.register("password")} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" busy={isSubmitting}>{isSubmitting ? "Deleting" : "Delete my account"}</Button>
            <Button variant="secondary" onClick={() => { form.reset(); setOpen(false); }}>Keep my account</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="mt-4 border-berry text-berry hover:bg-berry-soft" onClick={() => setOpen(true)}>Delete my account</Button>
      )}
    </section>
  );
}
