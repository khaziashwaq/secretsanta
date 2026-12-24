"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { logIn, safeNext } from "@/lib/api";
import { loginSchema, showErrors } from "@/lib/forms";
import { useSession } from "@/lib/use-session";

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { status, signedIn } = useSession();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (status === "signed_in") router.replace(next as never);
  }, [status, next, router]);

  const submit = form.handleSubmit(async ({ email, password }) => {
    setProblem(null);
    try {
      await logIn(email, password);
      form.reset();
      signedIn();
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });

  return (
    <>
      <h1>Log in</h1>
      <form method="post" onSubmit={submit} noValidate className="mt-8 grid gap-5">
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...form.register("email")} />
        <PasswordField label="Password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Logging in" : "Log in"}</Button>
      </form>
      <p className="mt-6"><Link href="/forgot-password" className="underline underline-offset-4">Forgotten your password?</Link></p>
      <p className="mt-2">New here? <Link href="/register" className="font-semibold underline underline-offset-4">Sign up</Link></p>
    </>
  );
}
