"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { CheckboxField, PasswordField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { brand } from "@/config/brand";
import { api } from "@/lib/api";
import { registerSchema, showErrors } from "@/lib/forms";
import { ResendVerification } from "./resend-verification";

export function RegisterForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { display_name: "", email: "", password: "", is_adult: false, terms: false },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ display_name, email, password, is_adult }) => {
    setProblem(null);
    try {
      await api("/auth/register", {
        method: "POST",
        body: { display_name, email, password, is_adult, terms_version: brand.termsVersion },
      });
      form.reset();
      setSentTo(email);
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });

  if (sentTo)
    return (
      <div role="status">
        <h1>Check your email</h1>
        <p className="mt-4 text-lg">
          We&apos;ve written to <strong className="break-all">{sentTo}</strong>. Open the link inside to continue. It can
          take a minute, and it sometimes lands in spam.
        </p>
        <div className="mt-6"><ResendVerification email={sentTo} /></div>
      </div>
    );

  return (
    <>
      <h1>Sign up</h1>
      <form method="post" onSubmit={submit} noValidate className="mt-8 grid gap-5">
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <TextField label="Display name" hint="Other people see this. It doesn't have to be your real name." autoComplete="nickname" error={errors.display_name?.message} {...form.register("display_name")} />
        <TextField label="Email" hint="Never shown to anyone." type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...form.register("email")} />
        <PasswordField label="Password" hint="At least 10 characters. A few random words work well." autoComplete="new-password" error={errors.password?.message} {...form.register("password")} />
        <div>
          <CheckboxField label="I'm 18 or older" error={errors.is_adult?.message} {...form.register("is_adult")} />
          <CheckboxField
            label={<>I accept the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy notice</Link></>}
            error={errors.terms?.message}
            {...form.register("terms")}
          />
        </div>
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Signing up" : "Sign up"}</Button>
      </form>
      <p className="mt-6">Already have an account? <Link href="/login" className="font-semibold underline underline-offset-4">Log in</Link></p>
    </>
  );
}
