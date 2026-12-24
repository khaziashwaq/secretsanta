"use client";

import { TextField } from "@/components/ui/field";
import { parseRupees } from "@/lib/exchange";

/** null means no limit; undefined means what was typed isn't a usable amount. */
export function readLimit(text: string): number | null | undefined {
  const paise = parseRupees(text);
  return typeof paise === "number" && (paise < 10_000 || paise > 10_000_000) ? undefined : paise;
}

export function LimitField({ value, onChange, invalid }: { value: string; onChange: (value: string) => void; invalid: boolean }) {
  return (
    <TextField
      label="Your spending limit"
      optional
      hint="For the gift and postage together, in rupees. Only you see it. We'll warn you before anything goes over."
      inputMode="numeric"
      placeholder="700"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={invalid ? "Enter whole rupees, at least ₹100." : undefined}
    />
  );
}
