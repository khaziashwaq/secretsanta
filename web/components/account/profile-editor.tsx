"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Avatar } from "@/components/brand/avatar";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { ChipGroup, SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { avatars, giftCategories, interests, keysOf, states, type Me } from "@/lib/catalog";
import { profileSchema, showErrors } from "@/lib/forms";
import { meQuery } from "@/lib/queries";

export function ProfileEditor() {
  const me = useQuery({ ...meQuery, refetchOnWindowFocus: false });
  if (me.isPending) return <Loading what="your profile" />;
  if (me.isError) return <LoadProblem error={me.error} retry={() => void me.refetch()} />;
  return <Editor me={me.data} />;
}

function Editor({ me }: { me: Me }) {
  const queries = useQueryClient();
  const [avatar, setAvatar] = useState(me.avatar_key);
  const [picked, setPicked] = useState({
    interests: me.interests,
    liked_categories: me.liked_categories,
    disliked_categories: me.disliked_categories,
  });
  const [result, setResult] = useState<{ saved: boolean; message: string } | null>(null);
  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      display_name: me.display_name,
      username: me.username,
      city: me.city ?? "",
      state_code: me.state_code ?? "",
      pin_code: me.pin_code ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const overlap = picked.liked_categories.filter((c) => picked.disliked_categories.includes(c));
  const overlapMessage = overlap.length
    ? `${overlap.map((c) => giftCategories[c]).join(" and ")} can't be in both lists.`
    : undefined;

  const submit = form.handleSubmit(async (values) => {
    if (overlap.length) return;
    setResult(null);
    try {
      const body = {
        ...values,
        ...picked,
        avatar_key: avatar,
        city: values.city || null,
        state_code: values.state_code || null,
        pin_code: values.pin_code || null,
      };
      const saved = await api<Me>("/users/me", { method: "PATCH", body });
      queries.setQueryData(meQuery.queryKey, saved);
      form.reset({ ...values, username: saved.username, display_name: saved.display_name, pin_code: saved.pin_code ?? "" });
      setResult({ saved: true, message: "Profile saved." });
    } catch (error) {
      const message = showErrors(form, error);
      if (message) setResult({ saved: false, message });
    }
  });

  return (
    <form method="post" onSubmit={submit} noValidate>
      <h1>Your profile</h1>

      <section className="mt-8 grid gap-5">
        <div>
          <h2>What others see</h2>
          <p className="mt-1 text-mute">
            {me.email_verified ? (
              <>Anyone can view <Link href={`/people/${me.username}`} className="underline">your public profile</Link>.</>
            ) : (
              "Your public profile appears once you confirm your email."
            )}
          </p>
        </div>
        <fieldset>
          <legend className="font-semibold">Picture</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {keysOf(avatars).map((key) => (
              <label
                key={key}
                className="rounded-2xl border-3 border-transparent p-1 has-checked:border-forest has-focus-visible:outline-3 has-focus-visible:outline-gold"
              >
                <input type="radio" name="avatar" className="sr-only" checked={avatar === key} onChange={() => setAvatar(key)} />
                <Avatar name={key} className="size-15" />
                <span className="sr-only">{avatars[key]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Display name" autoComplete="nickname" error={errors.display_name?.message} {...form.register("display_name")} />
          <TextField label="Username" autoComplete="off" autoCapitalize="none" spellCheck={false} error={errors.username?.message} {...form.register("username")} />
          <TextField label="City" optional error={errors.city?.message} {...form.register("city")} />
          <SelectField label="State" optional error={errors.state_code?.message} {...form.register("state_code")}>
            <option value="">Not set</option>
            {keysOf(states).map((code) => <option key={code} value={code}>{states[code]}</option>)}
          </SelectField>
        </div>
        <ChipGroup label="Interests" options={interests} value={picked.interests} onChange={(v) => setPicked({ ...picked, interests: v })} />
      </section>

      <section className="mt-12 grid gap-6 border-t border-line pt-8">
        <div>
          <h2>Only for you, for now</h2>
          <p className="mt-1 text-mute">Your PIN code is never shown. It helps us estimate postage. Your assigned Santa will see your gift preferences.</p>
        </div>
        <TextField label="PIN code" optional inputMode="numeric" className="max-w-48" error={errors.pin_code?.message} {...form.register("pin_code")} />
        <ChipGroup label="Gifts I'd enjoy" options={giftCategories} value={picked.liked_categories} onChange={(v) => setPicked({ ...picked, liked_categories: v })} />
        <ChipGroup label="Gifts I'd rather not get" options={giftCategories} value={picked.disliked_categories} error={overlapMessage} onChange={(v) => setPicked({ ...picked, disliked_categories: v })} />
      </section>

      <div className="mt-10 grid justify-items-start gap-4">
        {result && <Notice tone={result.saved ? "success" : "problem"} live>{result.message}</Notice>}
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Saving" : "Save profile"}</Button>
      </div>
    </form>
  );
}
