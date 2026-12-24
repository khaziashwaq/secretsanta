"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ApiError, api, forgetSession } from "@/lib/api";
import { resetSchema, showErrors } from "@/lib/forms";
import { useLinkToken } from "@/lib/use-link-token";

const spentTitles: Record<string, string> = {
  link_used: "This link has already been used",
  link_expired: "This link has expired",
  link_invalid: "This link isn't valid",
};

export function ResetPassword() {
  const token = useLinkToken();
  const [done, setDone] = useState(false);
  const [spent, setSpent] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: "" } });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ password }) => {
    setProblem(null);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, password } });
      forgetSession();
      form.reset();
      setDone(true);
    } catch (error) {
      if (error instanceof ApiError && error.code in spentTitles) setSpent(error.code);
      else setProblem(showErrors(form, error));
    }
  });

  if (done)
    return (
      <div role="status">
        <h1>Your password is changed</h1>
        <p className="mt-4 text-lg">We&apos;ve signed you out everywhere. Log in with your new password.</p>
        {/* A full page load, so nothing from an earlier login stays in memory. */}
        {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
        <Button className="mt-6" onClick={() => window.location.assign("/login")}>Log in</Button>
      </div>
    );

  if (token === null || spent)
    return (
      <>
        <h1>{spentTitles[spent ?? "link_invalid"]}</h1>
        <p className="mt-4 text-lg">Each link works once, for one hour. You can ask for another.</p>
        <Button asChild className="mt-6"><Link href="/forgot-password">Get a new link</Link></Button>
      </>
    );

  return (
    <>
      <h1>Choose a new password</h1>
      <form method="post" onSubmit={submit} noValidate className="mt-8 grid gap-5">
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <PasswordField label="New password" hint="At least 10 characters. A few random words work well." autoComplete="new-password" error={errors.password?.message} {...form.register("password")} />
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Saving" : "Save password"}</Button>
      </form>
    </>
  );
}
