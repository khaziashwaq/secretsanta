"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { Cover } from "@/components/brand/covers";
import { Button } from "@/components/ui/button";
import { ChipGroup, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { coverNames, keysOf, states, themes, type StateCode } from "@/lib/catalog";
import { addDays, dayOf } from "@/lib/dates";
import { parseRupees } from "@/lib/exchange";
import { formatPaise } from "@/lib/money";
import type { DATE_FIELDS, ExchangeForm } from "./form";

type StepProps = { form: UseFormReturn<ExchangeForm> };

export function IdeaStep({ form }: StepProps) {
  const { errors } = form.formState;
  return (
    <>
      <TextField label="Name" hint="For example, Smells Like Home." maxLength={80} error={errors.name?.message} {...form.register("name")} />
      <TextAreaField label="Description" optional hint="What makes this one fun? Leave out personal details." maxLength={600} rows={3} error={errors.description?.message} {...form.register("description")} />
      <SelectField label="Theme" error={errors.theme?.message} {...form.register("theme")}>
        {keysOf(themes).map((key) => <option key={key} value={key}>{themes[key]}</option>)}
      </SelectField>
      <fieldset>
        <legend className="font-semibold">Cover</legend>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {keysOf(coverNames).map((key) => (
            <label key={key} className="relative cursor-pointer overflow-hidden rounded-xl border-3 border-transparent p-0.5 has-checked:border-forest has-focus-visible:outline-3 has-focus-visible:outline-gold">
              <input type="radio" value={key} className="sr-only" {...form.register("cover_key")} />
              <Cover name={key} className="h-20 w-full rounded-lg" />
              <span className="sr-only">{coverNames[key]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

function Choice({ form, name, value, title, children }: StepProps & { name: "visibility" | "region"; value: string; title: string; children: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl border-2 border-line bg-paper p-4 has-checked:border-forest has-focus-visible:outline-3 has-focus-visible:outline-gold">
      <input type="radio" value={value} className="mt-1 size-5 shrink-0 accent-forest" {...form.register(name)} />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-base text-mute">{children}</span>
      </span>
    </label>
  );
}

export function PeopleStep({ form }: StepProps) {
  const { errors } = form.formState;
  const region = useWatch({ control: form.control, name: "region" });
  return (
    <>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Who can find it?</legend>
        <Choice form={form} name="visibility" value="public" title="Anyone">It&apos;s listed for everyone to explore.</Choice>
        <Choice form={form} name="visibility" value="private" title="Only people with the link">It never appears in search.</Choice>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Where do they live?</legend>
        <Choice form={form} name="region" value="all" title="Anywhere in India">More people can join.</Choice>
        <Choice form={form} name="region" value="some" title="Certain states">Postage can be cheaper within one state.</Choice>
      </fieldset>
      {region === "some" && (
        <Controller
          control={form.control}
          name="allowed_states"
          render={({ field }) => (
            <ChipGroup label="States" hint="Include your own, because you take part too." options={states} value={field.value as StateCode[]} onChange={field.onChange} error={errors.allowed_states?.message} />
          )}
        />
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Fewest people" hint="Below this, it's cancelled and nobody sends anything." type="number" inputMode="numeric" min={3} max={500} error={errors.min_participants?.message} {...form.register("min_participants", { valueAsNumber: true })} />
        <MostPeople form={form} />
      </div>
      <p className="text-mute">In a group of three, everyone can work out who sent their box. With more people it stays a surprise.</p>
    </>
  );
}

export function MostPeople({ form }: StepProps) {
  return (
    <TextField label="Most people" hint="You're the first of them." type="number" inputMode="numeric" min={3} max={500} error={form.formState.errors.max_participants?.message} {...form.register("max_participants", { valueAsNumber: true })} />
  );
}

export function BudgetStep({ form }: StepProps) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string>();
  const budgets = useWatch({ control: form.control, name: "budgets" });
  const change = (next: number[]) => {
    form.setValue("budgets", next.sort((a, b) => a - b), { shouldValidate: true, shouldDirty: true });
    setProblem(undefined);
  };
  const add = () => {
    const paise = parseRupees(text);
    if (typeof paise !== "number" || paise < 10_000 || paise > 1_000_000) return setProblem("Enter whole rupees between ₹100 and ₹10,000.");
    if (budgets.includes(paise)) return setProblem("That one's already in the list.");
    if (budgets.length >= 5) return setProblem("Five is the most. Remove one first.");
    change([...budgets, paise]);
    setText("");
  };
  return (
    <>
      <div>
        <p className="font-semibold">People will vote on these</p>
        <p className="text-base text-mute">Offer 2 to 5, for the things in the box, without postage. Include a low one so nobody is priced out.</p>
        <ul className="mt-3 flex flex-wrap gap-3">
          {budgets.map((paise) => (
            <li key={paise} className="flex items-center rounded-full border-2 border-forest bg-paper pl-5 text-lg font-bold">
              {formatPaise(paise)}
              <button type="button" className="grid size-12 place-items-center rounded-full" onClick={() => change(budgets.filter((b) => b !== paise))}>
                <X size={18} aria-hidden />
                <span className="sr-only">Remove {formatPaise(paise)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-end gap-3">
        <div className="w-40">
          <TextField
            label="Add a budget"
            inputMode="numeric"
            placeholder="400"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              add();
            }}
          />
        </div>
        <Button variant="secondary" onClick={add}>Add</Button>
      </div>
      <p role="alert" className="text-base font-medium text-berry empty:hidden">{problem ?? form.formState.errors.budgets?.message}</p>
    </>
  );
}

const dateLabels: Record<(typeof DATE_FIELDS)[number], [string, string]> = {
  join_deadline: ["Joining closes", "People can also vote from the moment they join."],
  voting_deadline: ["Voting closes", "The winning budget is fixed here."],
  matching_at: ["Everyone is matched", "At least 3 days after voting, so people have time to pack."],
  dispatch_deadline: ["Post boxes by", "At least 3 days after matching."],
  delivery_deadline: ["Boxes should arrive by", "At least 4 days for the post."],
};

export function DatesStep({ form }: StepProps) {
  const today = dayOf(new Date());
  return (
    <>
      {(Object.keys(dateLabels) as (keyof typeof dateLabels)[]).map((name) => (
        <TextField key={name} label={dateLabels[name][0]} hint={dateLabels[name][1]} type="date" min={addDays(today, 1)} max={addDays(today, 180)} className="max-w-60" error={form.formState.errors[name]?.message} {...form.register(name)} />
      ))}
      <p className="text-mute">Everything closes at 8:00 pm, India time.</p>
    </>
  );
}
