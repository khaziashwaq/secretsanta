"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { emailSchema, showErrors } from "@/lib/forms";

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (body) => {
    setProblem(null);
    try {
      await api("/auth/forgot-password", { method: "POST", body });
      setSent(true);
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });

  if (sent)
    return (
      <div role="status">
        <h1>Check your email</h1>
        <p className="mt-4 text-lg">If there&apos;s an account for that address, a link is on its way. It works for one hour.</p>
        <Button variant="secondary" className="mt-6" onClick={() => setSent(false)}>Try another email</Button>
      </div>
    );

  return (
    <>
      <h1>Forgotten your password?</h1>
      <p className="mt-4 text-lg">Enter your email and we&apos;ll send you a link to choose a new one.</p>
      <form method="post" onSubmit={submit} noValidate className="mt-6 grid gap-5">
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...form.register("email")} />
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Sending" : "Send the link"}</Button>
      </form>
      <p className="mt-6"><Link href="/login" className="underline underline-offset-4">Back to log in</Link></p>
    </>
  );
}
