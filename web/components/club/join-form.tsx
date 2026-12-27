"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { AddressFields } from "@/components/account/address-fields";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { joinSchema, showErrors } from "@/lib/forms";

export const emptyAddress = { recipient_name: "", phone: "", line1: "", line2: "", landmark: "", city: "", state_code: "", pin_code: "" };

export function JoinForm({ slug, name }: { slug: string; name: string }) {
  const [joined, setJoined] = useState<{ email: string; payment_url: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(joinSchema), defaultValues: { ...emptyAddress, email: "", agreed: false } });
  const { errors, isSubmitting } = form.formState;
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (joined) done.current?.focus();
  }, [joined]);

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    const { agreed, ...body } = values;
    if (!agreed) return;
    try {
      const { payment_url } = await api<{ payment_url: string }>(`/clubs/${slug}/join`, { method: "POST", body });
      form.reset();
      setJoined({ email: body.email, payment_url });
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  const field = (key: keyof typeof emptyAddress) => ({ error: errors[key]?.message, ...form.register(key) });

  if (joined)
    return (
      <div ref={done} tabIndex={-1} className="mt-6 max-w-2xl rounded-2xl border-2 border-(--club) bg-paper p-6 focus:outline-none">
        <h3 className="text-2xl">One step left: pay {name}</h3>
        <p className="mt-2">You&apos;ll be on their posting list once your payment reaches them. Use the same name, so they can match it to you.</p>
        <a href={joined.payment_url} rel="noreferrer" className="mt-5 inline-flex min-h-12 items-center rounded-[10px] bg-(--club) px-6 font-semibold text-white hover:brightness-90">Pay on Razorpay</a>
        <p className="mt-5">We&apos;ve emailed <strong className="break-all">{joined.email}</strong> a private link. Keep it: that&apos;s how you change your address, pause or cancel.</p>
      </div>
    );

  return (
    <form method="post" onSubmit={submit} noValidate className="mt-6 grid max-w-3xl gap-5 rounded-2xl border border-line bg-paper p-5 sm:grid-cols-2 sm:p-6">
      {problem && <Notice tone="problem" live className="sm:col-span-2">{problem}</Notice>}
      <div className="sm:col-span-2">
        <TextField label="Email" hint="For your private link, and to tell you when each box is posted." type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...form.register("email")} />
      </div>
      <AddressFields field={field} />
      <div className="sm:col-span-2">
        <CheckboxField
          label={<>{name} can see these details so they can post to me. I&apos;ve read the <Link href="/privacy" className="underline">privacy notice</Link>.</>}
          error={errors.agreed?.message}
          {...form.register("agreed")}
        />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" busy={isSubmitting} className="border-(--club) bg-(--club) hover:border-(--club) hover:bg-(--club) hover:brightness-90">{isSubmitting ? "Joining" : "Join and go to payment"}</Button>
      </div>
    </form>
  );
}
