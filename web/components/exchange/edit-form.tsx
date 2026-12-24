"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import type { ExchangeDetail } from "@/lib/catalog";
import { showErrors } from "@/lib/forms";
import { useExchange } from "@/lib/use-exchange";
import { DATE_FIELDS, creationBody, exchangeSchema, formFrom, type ExchangeForm } from "./form";
import { BudgetStep, DatesStep, IdeaStep, MostPeople } from "./form-steps";
import type { PanelProps } from "./types";

export function EditExchange({ slug }: { slug: string }) {
  const { query, send, show } = useExchange(slug);
  if (query.isPending) return <Loading what="this exchange" />;
  if (!query.data) return <LoadProblem error={query.error} retry={() => void query.refetch()} />;
  const exchange = query.data;
  if (!exchange.viewer.is_creator || !["open", "voting", "review"].includes(exchange.status))
    return (
      <>
        <h1>You can&apos;t edit this exchange</h1>
        <p className="mt-4 text-lg">{exchange.viewer.is_creator ? "It's too far along to change." : "Only the person who created it can."}</p>
        <Button asChild className="mt-6"><Link href={`/exchanges/${slug}`}>Back to the exchange</Link></Button>
      </>
    );
  return <Editor exchange={exchange} send={send} show={show} />;
}

function Editor({ exchange, send, show }: PanelProps) {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<ExchangeForm>({ resolver: zodResolver(exchangeSchema), defaultValues: formFrom(exchange) });
  const { isSubmitting, dirtyFields } = form.formState;
  const open = exchange.status === "open";
  const canBudget = open && exchange.budgeting.options.every((option) => option.votes === 0);
  const canDates = open && exchange.member_count === 1;

  const save = form.handleSubmit(async (values) => {
    setProblem(null);
    const { name, description, theme, cover_key, max_participants, budgets_paise, dates } = creationBody(values);
    const datesChanged = DATE_FIELDS.some((field) => dirtyFields[field]);
    try {
      show(
        await send<ExchangeDetail>("", "PATCH", {
          name, description, theme, cover_key,
          ...(dirtyFields.max_participants && { max_participants }),
          ...(dirtyFields.budgets && { budgets_paise }),
          ...(datesChanged && { dates }),
        }),
      );
      router.push(`/exchanges/${exchange.slug}`);
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });

  return (
    <form method="post" noValidate onSubmit={save}>
      <h1>Edit your exchange</h1>
      <div className="mt-8 grid gap-7">
        <IdeaStep form={form} />
        {open && <div className="max-w-xs"><MostPeople form={form} /></div>}
        <section className="grid gap-5 border-t border-line pt-7">
          <h2>Budgets</h2>
          {canBudget ? <BudgetStep form={form} /> : <p>These are fixed, because {open ? "someone has voted" : "joining has closed"}.</p>}
        </section>
        <section className="grid gap-5 border-t border-line pt-7">
          <h2>Dates</h2>
          {canDates ? <DatesStep form={form} /> : <p>These are fixed, because {open ? "someone else has joined" : "joining has closed"}.</p>}
        </section>
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Saving" : "Save changes"}</Button>
          <Button asChild variant="secondary"><Link href={`/exchanges/${exchange.slug}`}>Cancel</Link></Button>
        </div>
      </div>
    </form>
  );
}
