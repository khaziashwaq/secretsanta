"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api } from "@/lib/api";
import { keysOf, states, type Address } from "@/lib/catalog";
import { addressSchema, showErrors } from "@/lib/forms";

type Props = { address?: Address; onSaved: () => Promise<void>; onCancel: () => void };

const startingValues = (address?: Address) => ({
  recipient_name: address?.recipient_name ?? "",
  phone: address?.phone ?? "",
  line1: address?.line1 ?? "",
  line2: address?.line2 ?? "",
  landmark: address?.landmark ?? "",
  city: address?.city ?? "",
  state_code: address?.state_code ?? "",
  pin_code: address?.pin_code ?? "",
  is_default: address?.is_default ?? false,
});

export function AddressForm({ address, onSaved, onCancel }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(addressSchema), defaultValues: startingValues(address) });
  const { errors, isSubmitting } = form.formState;
  const { setFocus } = form;
  useEffect(() => setFocus("recipient_name"), [setFocus]);

  const submit = form.handleSubmit(async (body) => {
    setProblem(null);
    try {
      await api(address ? `/users/me/addresses/${address.id}` : "/users/me/addresses", {
        method: address ? "PUT" : "POST",
        body,
      });
      await onSaved();
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  const field = (name: keyof typeof errors) => ({ error: errors[name as "city"]?.message, ...form.register(name as "city") });

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-5 rounded-2xl border border-line bg-paper p-5 sm:grid-cols-2 sm:p-6">
      <h2 className="sm:col-span-2">{address ? "Edit address" : "New address"}</h2>
      {problem && <Notice tone="problem" live className="sm:col-span-2">{problem}</Notice>}
      <TextField label="Name for the parcel" hint="Printed on the label." autoComplete="name" {...field("recipient_name")} />
      <TextField label="Mobile number" hint="For the delivery person." type="tel" autoComplete="tel" {...field("phone")} />
      <div className="sm:col-span-2"><TextField label="Flat, house or building" autoComplete="address-line1" {...field("line1")} /></div>
      <div className="sm:col-span-2"><TextField label="Street and area" optional autoComplete="address-line2" {...field("line2")} /></div>
      <TextField label="Landmark" optional {...field("landmark")} />
      <TextField label="PIN code" inputMode="numeric" autoComplete="postal-code" {...field("pin_code")} />
      <TextField label="City or town" autoComplete="address-level2" {...field("city")} />
      <SelectField label="State" autoComplete="address-level1" {...field("state_code")}>
        <option value="">Choose a state</option>
        {keysOf(states).map((code) => <option key={code} value={code}>{states[code]}</option>)}
      </SelectField>
      {!address?.is_default && (
        <div className="sm:col-span-2"><CheckboxField label="Use this as my default address" {...form.register("is_default")} /></div>
      )}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" busy={isSubmitting}>{isSubmitting ? "Saving" : "Save address"}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
