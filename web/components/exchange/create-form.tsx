"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ResendVerification } from "@/components/account/resend-verification";
import { Cover } from "@/components/brand/covers";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { themes, type CoverKey, type ExchangeDetail, type StateCode, type Theme } from "@/lib/catalog";
import { deadlineOn, formatDay } from "@/lib/dates";
import { budgetList, placeOf } from "@/lib/exchange";
import { showErrors } from "@/lib/forms";
import { meQuery } from "@/lib/queries";
import { STEPS, creationBody, exchangeSchema, newExchange, type ExchangeForm } from "./form";
import { BudgetStep, DatesStep, IdeaStep, PeopleStep } from "./form-steps";

export function CreateExchange() {
  const me = useQuery(meQuery);
  if (me.isPending) return <Loading what="the form" />;
  if (me.isError) return <LoadProblem error={me.error} retry={() => void me.refetch()} />;
  if (!me.data.email_verified)
    return (
      <>
        <h1>Confirm your email first</h1>
        <p className="mt-4 mb-6 text-lg">You need a confirmed email to create an exchange. Open the link we sent to <span className="break-all">{me.data.email}</span>.</p>
        <ResendVerification email={me.data.email} />
      </>
    );
  return <Wizard />;
}

const REVIEW = STEPS.length;

function Wizard() {
  const router = useRouter();
  const queries = useQueryClient();
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  // One key per exchange, so pressing Publish again after a lost reply can't make two.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [moved, setMoved] = useState(false);
  const form = useForm<ExchangeForm>({ resolver: zodResolver(exchangeSchema), defaultValues: newExchange() });
  const { isSubmitting } = form.formState;

  const go = (to: number) => {
    setMoved(true);
    setProblem(null);
    setStep(to);
  };

  const publish = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      const made = await api<ExchangeDetail>("/exchanges", { method: "POST", body: creationBody(values), headers: { "Idempotency-Key": key } });
      void queries.invalidateQueries({ queryKey: ["my-exchanges"] });
      void queries.invalidateQueries({ queryKey: ["exchanges"] });
      router.push(`/exchanges/${made.slug}`);
      // This page stays in memory after leaving it. Start afresh next time.
      setKey(crypto.randomUUID());
      form.reset(newExchange());
      setStep(0);
      setMoved(false);
    } catch (error) {
      setProblem(showErrors(form, error) ?? "Some details need another look. Go back to see them.");
    }
  });

  const next = async () => {
    if (await form.trigger(STEPS[step].fields, { shouldFocus: true })) go(step + 1);
  };

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        if (step === REVIEW) return void publish(event);
        event.preventDefault();
        void next();
      }}
    >
      <h1>Create an exchange</h1>
      <p className="mt-6 text-mute">Step {step + 1} of {REVIEW + 1}</p>
      <StepHeading key={step} focus={moved}>{step === REVIEW ? "Check and publish" : STEPS[step].title}</StepHeading>
      <div className="mt-6 grid gap-7">
        {step === 0 && <IdeaStep form={form} />}
        {step === 1 && <PeopleStep form={form} />}
        {step === 2 && <BudgetStep form={form} />}
        {step === 3 && <DatesStep form={form} />}
        {step === REVIEW && <Review form={form} edit={go} />}
        {problem && <Notice tone="problem" live>{problem}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={isSubmitting}>{step === REVIEW ? (isSubmitting ? "Publishing" : "Publish") : "Continue"}</Button>
          {step > 0 && <Button variant="secondary" onClick={() => go(step - 1)}>Back</Button>}
        </div>
      </div>
    </form>
  );
}

/** Takes the focus after moving between steps, so the new one is announced and starts at the top. */
function StepHeading({ focus, children }: { focus: boolean; children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);
  return <h2 ref={heading} tabIndex={-1} className="outline-none">{children}</h2>;
}

function Review({ form, edit }: { form: ReturnType<typeof useForm<ExchangeForm>>; edit: (step: number) => void }) {
  const values = useWatch({ control: form.control }) as ExchangeForm;
  const rows: [string, React.ReactNode][] = [
    [values.name, <>{values.description && <span className="block">{values.description}</span>}Theme: {themes[values.theme as Theme]}</>],
    [
      values.visibility === "public" ? "Anyone can find it" : "Only people with the link",
      <>{placeOf(values.region === "some" ? (values.allowed_states as StateCode[]) : null)}. {values.min_participants} to {values.max_participants} people, including you.</>,
    ],
    ["Budgets", <>{budgetList(values.budgets)}</>],
    [
      "Dates",
      <>
        Joining closes {formatDay(deadlineOn(values.join_deadline))}. Voting closes {formatDay(deadlineOn(values.voting_deadline))}. Matching is
        on {formatDay(deadlineOn(values.matching_at))}. Boxes are posted by {formatDay(deadlineOn(values.dispatch_deadline))} and arrive
        by {formatDay(deadlineOn(values.delivery_deadline))}. Everything closes at 8:00 pm, India time.
      </>,
    ],
  ];
  return (
    <>
      <Cover name={values.cover_key as CoverKey} className="h-32 w-full rounded-2xl" />
      <ul className="border-t border-line">
        {rows.map(([title, text], i) => (
          <li key={i} className="flex items-start justify-between gap-4 border-b border-line py-4">
            <div className="min-w-0">
              <h3 className="break-words">{title}</h3>
              <p className="mt-1 break-words text-mute">{text}</p>
            </div>
            <Button variant="quiet" onClick={() => edit(i)}>Edit<span className="sr-only"> {STEPS[i].title}</span></Button>
          </li>
        ))}
      </ul>
      <p>You&apos;ll be the first person in. Once someone else joins, the dates stay fixed, and once someone votes, so do the budgets.</p>
    </>
  );
}
