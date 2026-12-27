"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { clubColors, myClubQuery, paiseFrom, rupeesFrom, slugFrom, type ClubColor, type MyClub } from "@/lib/club";
import { clubSchema, showErrors } from "@/lib/forms";
import { useMyClub } from "./require-club";

const starting = (club?: MyClub) => ({
  name: club?.name ?? "",
  slug: club?.slug ?? "",
  tagline: club?.tagline ?? "",
  about: club?.about ?? "",
  price: club ? rupeesFrom(club.price_paise) : "",
  price_note: club?.price_note ?? "",
  payment_url: club?.payment_url ?? "",
  instagram: club?.instagram ?? "",
  color: club?.color ?? ("forest" as ClubColor),
  refund_policy: club?.refund_policy ?? "",
  lost_policy: club?.lost_policy ?? "",
  wait_days: club?.wait_days ?? 21,
  accepting: club?.accepting ?? true,
  reminders: club?.reminders ?? true,
});

function useClubForm(club?: MyClub) {
  const queries = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm({ resolver: zodResolver(clubSchema), defaultValues: starting(club) });
  const submit = form.handleSubmit(async ({ price, ...rest }) => {
    setProblem(null);
    setSaved(false);
    try {
      const next = await api<MyClub>("/my-club", { method: club ? "PUT" : "POST", body: { ...rest, price_paise: paiseFrom(price) } });
      queries.setQueryData(myClubQuery.queryKey, next);
      void queries.invalidateQueries({ queryKey: ["my-club", "kit"] });
      form.reset(starting(next));
      setSaved(true);
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  const { errors } = form.formState;
  const field = (name: keyof typeof errors) => ({ error: errors[name as "name"]?.message, ...form.register(name as "name") });
  return { form, submit, field, problem, saved };
}
type ClubForm = ReturnType<typeof useClubForm>;

function PriceAndPayment({ field }: Pick<ClubForm, "field">) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Price in rupees, each month" inputMode="decimal" placeholder="399" {...field("price")} />
        <TextField label="What the price covers" optional placeholder="postage included" {...field("price_note")} />
      </div>
      <TextField
        label="Razorpay link"
        hint="Members pay you here. In Razorpay, make a subscription link or a payment page and paste its address. The money goes straight to you; we never touch it."
        type="url"
        inputMode="url"
        placeholder="https://rzp.io/rzp/your-club"
        {...field("payment_url")}
      />
    </>
  );
}

function ColorPicker({ form }: Pick<ClubForm, "form">) {
  return (
    <fieldset>
      <legend className="font-semibold">Colour</legend>
      <p className="text-base text-mute">Used on your page and in the pictures we make for you.</p>
      <div className="mt-2.5 flex flex-wrap gap-2.5">
        {(Object.keys(clubColors) as ClubColor[]).map((key) => (
          <label key={key} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-line py-1 pr-4 pl-1.5 has-checked:border-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold">
            <input type="radio" value={key} className="sr-only" {...form.register("color")} />
            <span aria-hidden className="size-7 rounded-full" style={{ background: clubColors[key].deep }} />
            {clubColors[key].name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function StartClub() {
  const { form, submit, field, problem } = useClubForm();
  const [touchedLink, setTouchedLink] = useState(false);
  const slug = useWatch({ control: form.control, name: "slug" });
  const name = field("name");
  const link = field("slug");
  return (
    <>
      <h1>Set up your club</h1>
      <p className="mt-4 max-w-[58ch] text-lg">This makes your page. You can change everything later, and add your first box next.</p>
      <form method="post" onSubmit={submit} noValidate className="mt-8 grid max-w-2xl gap-6">
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <TextField
          label="Club name"
          {...name}
          onChange={(event) => {
            if (!touchedLink) form.setValue("slug", slugFrom(event.target.value));
            return name.onChange(event);
          }}
        />
        <TextField
          label="Link name"
          hint={`Your page will end in /c/${slug || "your-club"}`}
          autoCapitalize="none"
          spellCheck={false}
          {...link}
          onChange={(event) => {
            setTouchedLink(true);
            return link.onChange(event);
          }}
        />
        <TextField label="One line about it" optional placeholder="Hand-painted postcards from places that don't exist" {...field("tagline")} />
        <PriceAndPayment field={field} />
        <ColorPicker form={form} />
        <div><Button type="submit" busy={form.formState.isSubmitting}>Make my page</Button></div>
      </form>
    </>
  );
}

export function ClubSettings() {
  const club = useMyClub();
  const { form, submit, field, problem, saved } = useClubForm(club);
  return (
    <>
      <h1>Settings</h1>
      <form method="post" onSubmit={submit} noValidate className="mt-8 grid max-w-2xl gap-10">
        <section className="grid gap-5">
          <h2>Your page</h2>
          <TextField label="Club name" {...field("name")} />
          <TextField label="Link name" hint={club.active_members ? "Fixed once you have members, because it's in their emails." : "The last part of your page's address."} readOnly={club.active_members > 0} autoCapitalize="none" spellCheck={false} {...field("slug")} />
          <TextField label="One line about it" optional {...field("tagline")} />
          <TextAreaField label="Who makes it" optional hint="People like knowing whose hands packed it." rows={4} {...field("about")} />
          <TextField label="Instagram username" optional autoCapitalize="none" spellCheck={false} {...field("instagram")} />
          <ColorPicker form={form} />
        </section>
        <section className="grid gap-5">
          <h2>Price and payment</h2>
          <PriceAndPayment field={field} />
        </section>
        <section className="grid gap-5">
          <h2>Your rules</h2>
          <p className="max-w-[58ch]">Buyers hold back when these are missing, so your page says so until you write them.</p>
          <TextAreaField label="If mail doesn't arrive" optional rows={3} placeholder="I'll send it again, free, one time." {...field("lost_policy")} />
          <TextField label="Days to wait before reporting it lost" type="number" min={5} max={60} hint="Counted from the day you post." className="max-w-32" {...field("wait_days")} />
          <TextAreaField label="Refunds" optional rows={3} placeholder="Full refund if you cancel before orders close." {...field("refund_policy")} />
        </section>
        <section>
          <h2>Switches</h2>
          <div className="mt-2">
            <CheckboxField label="Taking new members" {...form.register("accepting")} />
            <CheckboxField label="Email me on days with a post to share" {...form.register("reminders")} />
          </div>
        </section>
        <div className="grid gap-4">
          {problem && <Notice tone="problem" live>{problem}</Notice>}
          {saved && !form.formState.isDirty && <Notice tone="success" live>Saved. Your page is up to date.</Notice>}
          {Object.keys(form.formState.errors).length > 0 && <Notice tone="problem" live>Something above needs another look.</Notice>}
          <div><Button type="submit" busy={form.formState.isSubmitting}>Save settings</Button></div>
        </div>
      </form>
    </>
  );
}
