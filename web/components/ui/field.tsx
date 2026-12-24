"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";

const control =
  "block w-full min-h-12 rounded-[10px] border border-field bg-paper px-3.5 py-2.5 text-ink aria-invalid:border-2 aria-invalid:border-berry";

type Common = { label: string; hint?: React.ReactNode; error?: string; optional?: boolean };

/** Label, hint and error around any control, connected for screen readers. */
function Wrapper({
  label, hint, error, optional, children,
}: Common & { children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {label} {optional && <span className="font-normal text-mute">(optional)</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-mute">
          {hint}
        </p>
      )}
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": described || undefined })}
      {error && (
        <p id={`${id}-error`} className="text-base font-medium text-berry">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, optional, className, ...props }: Common & React.ComponentProps<"input">) {
  return (
    <Wrapper {...{ label, hint, error, optional }}>
      {(aria) => <input {...props} {...aria} className={cn(control, className)} />}
    </Wrapper>
  );
}

export function TextAreaField({ label, hint, error, optional, ...props }: Common & React.ComponentProps<"textarea">) {
  return (
    <Wrapper {...{ label, hint, error, optional }}>
      {(aria) => <textarea {...props} {...aria} className={control} />}
    </Wrapper>
  );
}

export function PasswordField({ label, hint, error, ...props }: Common & React.ComponentProps<"input">) {
  const [visible, setVisible] = useState(false);
  return (
    <Wrapper {...{ label, hint, error }}>
      {(aria) => (
        <div className="relative">
          <input {...props} {...aria} type={visible ? "text" : "password"} className={cn(control, "pr-14")} />
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-[10px] text-mute"
          >
            {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
      )}
    </Wrapper>
  );
}

export function SelectField({
  label, hint, error, optional, children, ...props
}: Common & React.ComponentProps<"select">) {
  return (
    <Wrapper {...{ label, hint, error, optional }}>
      {(aria) => (
        <select {...props} {...aria} className={control}>
          {children}
        </select>
      )}
    </Wrapper>
  );
}

export function CheckboxField({
  label, error, ...props
}: { label: React.ReactNode; error?: string } & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label className="flex min-h-11 items-start gap-3 py-1.5">
        <input
          {...props}
          type="checkbox"
          className="mt-0.5 size-6 shrink-0 accent-forest"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p id={id} className="text-base font-medium text-berry">
          {error}
        </p>
      )}
    </div>
  );
}

/** Tappable choices, built on real checkboxes. */
export function ChipGroup<K extends string>({
  label, hint, error, options, value, onChange,
}: {
  label: string; hint?: string; error?: string; options: Record<K, string>; value: K[]; onChange: (value: K[]) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? id : undefined}>
      <legend className="font-semibold">{label}</legend>
      {hint && <p className="text-base text-mute">{hint}</p>}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {(Object.keys(options) as K[]).map((key) => (
          <label
            key={key}
            className="inline-flex min-h-11 items-center rounded-full border border-field px-4 has-checked:border-forest has-checked:bg-forest has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold"
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={value.includes(key)}
              onChange={(e) => onChange(e.target.checked ? [...value, key] : value.filter((v) => v !== key))}
            />
            {options[key]}
          </label>
        ))}
      </div>
      {error && (
        <p id={id} className="mt-2 text-base font-medium text-berry">
          {error}
        </p>
      )}
    </fieldset>
  );
}
