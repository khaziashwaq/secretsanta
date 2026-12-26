"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { ChipGroup, TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { giftCategories, type Me, type Wishlist } from "@/lib/catalog";
import { showErrors, wishlistSchema } from "@/lib/forms";
import { meQuery, wishlistQuery } from "@/lib/queries";

const ROWS = 3;
const MOST_IDEAS = 5;
const blank = { title: "", url: "", note: "" };
type Idea = typeof blank;

const isBlank = (idea: Idea) => !(idea.title.trim() || idea.url.trim() || idea.note.trim());
const atLeastThree = (ideas: Idea[]) => [...ideas, blank, blank, blank].slice(0, Math.max(ideas.length, ROWS));
const formValues = (list: Wishlist) => ({
  items: atLeastThree(list.items.map((item) => ({ ...item, url: item.url ?? "" }))),
  avoid: list.avoid,
  note: list.note,
});

export function WishlistEditor() {
  const list = useQuery({ ...wishlistQuery, refetchOnWindowFocus: false });
  const me = useQuery({ ...meQuery, refetchOnWindowFocus: false });
  if (list.isPending || me.isPending) return <Loading what="this page" />;
  if (list.isError) return <LoadProblem error={list.error} retry={() => void list.refetch()} />;
  if (me.isError) return <LoadProblem error={me.error} retry={() => void me.refetch()} />;
  return <Editor list={list.data} me={me.data} />;
}

function Editor({ list, me }: { list: Wishlist; me: Me }) {
  const queries = useQueryClient();
  const [picked, setPicked] = useState({ liked_categories: me.liked_categories, disliked_categories: me.disliked_categories });
  const [result, setResult] = useState<{ saved: boolean; message: string } | null>(null);
  const form = useForm({ resolver: zodResolver(wishlistSchema), defaultValues: formValues(list) });
  const rows = useFieldArray({ control: form.control, name: "items" });
  const { errors, isSubmitting } = form.formState;
  const overlap = picked.liked_categories.filter((c) => picked.disliked_categories.includes(c));

  const save = form.handleSubmit(async (values) => {
    if (overlap.length) return;
    setResult(null);
    // Close any gaps first, so that a message about the second idea lands beside the second idea.
    const items = values.items.filter((idea) => !isBlank(idea));
    form.setValue("items", atLeastThree(items));
    try {
      const saved = await api<Wishlist>("/users/me/wishlist", { method: "PUT", body: { ...values, items } });
      queries.setQueryData(meQuery.queryKey, await api<Me>("/users/me", { method: "PATCH", body: picked }));
      queries.setQueryData(wishlistQuery.queryKey, saved);
      // An exchange page may be waiting for this list.
      void queries.invalidateQueries({ queryKey: ["exchange"] });
      form.reset(formValues(saved));
      setResult({ saved: true, message: "Saved. Whoever sends to you will see it." });
    } catch (error) {
      const message = showErrors(form, error);
      if (message) setResult({ saved: false, message });
    }
  });

  return (
    <form method="post" onSubmit={save} noValidate>
      <h1>Things you like</h1>
      <p className="mt-4 text-lg">All of this is optional. Your box is packed before anyone knows who it&apos;s for, but whoever sends it can add a last little thing, or take something out. Only they will see this.</p>

      <section className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2>Small things that make you happy</h2>
        </div>
        <p className="mt-1 text-mute">A flavour of tea, old bus tickets, anything with a peacock on it.</p>
        <ol className="mt-5 grid gap-5">
          {rows.fields.map((row, i) => (
            <li key={row.id} className="grid gap-4 rounded-sm border-l-4 border-kraft bg-paper p-5">
              <TextField label={`Idea ${i + 1}`} placeholder="" autoComplete="off" error={errors.items?.[i]?.title?.message} {...form.register(`items.${i}.title`)} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Details" optional autoComplete="off" aria-label={`Details for idea ${i + 1}`} error={errors.items?.[i]?.note?.message} {...form.register(`items.${i}.note`)} />
                <TextField label="Link" optional inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label={`Link for idea ${i + 1}`} error={errors.items?.[i]?.url?.message} {...form.register(`items.${i}.url`)} />
              </div>
              {rows.fields.length > ROWS && (
                <Button variant="quiet" className="-ml-2 justify-self-start" onClick={() => rows.remove(i)}>
                  Remove<span className="sr-only"> idea {i + 1}</span>
                </Button>
              )}
            </li>
          ))}
        </ol>
        {rows.fields.length < MOST_IDEAS ? (
          <Button variant="secondary" className="mt-5" onClick={() => rows.append(blank)}>Add another idea</Button>
        ) : (
          <p className="mt-5 text-mute">Five ideas is the most you can add.</p>
        )}
      </section>

      <section className="mt-12 grid gap-6 border-t border-line pt-8">
        <h2>Good to know</h2>
        <ChipGroup label="Things I enjoy" options={giftCategories} value={picked.liked_categories} onChange={(v) => setPicked({ ...picked, liked_categories: v })} />
        <ChipGroup
          label="Things I'd rather not get"
          options={giftCategories}
          value={picked.disliked_categories}
          error={overlap.length ? `${overlap.map((c) => giftCategories[c]).join(" and ")} can't be in both lists.` : undefined}
          onChange={(v) => setPicked({ ...picked, disliked_categories: v })}
        />
        <TextAreaField label="Please avoid" optional hint="Allergies most of all." rows={2} error={errors.avoid?.message} {...form.register("avoid")} />
        <TextAreaField label="Note to whoever sends to you" optional hint="Leave out your phone number and address. We share what they need when it's time to send." rows={3} error={errors.note?.message} {...form.register("note")} />
      </section>

      <div className="mt-10 grid justify-items-start gap-4">
        {result && <Notice tone={result.saved ? "success" : "problem"} live>{result.message}</Notice>}
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Saving" : "Save"}</Button>
      </div>
    </form>
  );
}
