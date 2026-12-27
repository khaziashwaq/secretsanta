import type { UseFormRegisterReturn } from "react-hook-form";
import { SelectField, TextField } from "@/components/ui/field";
import { keysOf, states } from "@/lib/catalog";

type Name = "recipient_name" | "phone" | "line1" | "line2" | "landmark" | "pin_code" | "city" | "state_code";

/** An Indian postal address. Belongs in a form with two columns on wide screens. */
export function AddressFields({ field }: { field: (name: Name) => UseFormRegisterReturn & { error?: string } }) {
  return (
    <>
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
    </>
  );
}
