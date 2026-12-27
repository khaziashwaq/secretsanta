import { get, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { ApiError, messageOf } from "./api";

/** Put the API's field messages beside their fields, and return whatever is left for the top of the form. */
export function showErrors<T extends FieldValues>(form: UseFormReturn<T>, error: unknown): string | null {
  if (error instanceof ApiError) {
    const known = Object.entries(error.fields).filter(([name]) => get(form.getValues(), name) !== undefined);
    known.forEach(([name, message], index) =>
      form.setError(name as Path<T>, { message }, { shouldFocus: index === 0 }),
    );
    if (known.length) return null;
    const others = [...new Set(Object.values(error.fields))];
    if (others.length) return others.join(" ");
  }
  return messageOf(error);
}

const email = z.string().trim().pipe(z.email("Enter an email like name@example.com."));
const newPassword = z.string().min(10, "Use at least 10 characters.").max(128, "Use at most 128 characters.");

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password.") });

export const registerSchema = z.object({
  display_name: z.string().trim().min(1, "Enter a name.").max(40, "Use at most 40 characters."),
  email,
  password: newPassword,
  is_adult: z.boolean().refine(Boolean, "You need to be 18 or older to take part."),
  terms: z.boolean().refine(Boolean, "You need to accept these to continue."),
});

export const emailSchema = z.object({ email });
export const resetSchema = z.object({ password: newPassword });
export const passwordSchema = z.object({ password: z.string().min(1, "Enter your password.") });

// The API is the authority on these. Checks here only save a round trip.
const pin = z.string().trim().regex(/^[1-9]\d{2}\s?\d{3}$/, "Enter a 6-digit PIN code.");

export const profileSchema = z.object({
  display_name: registerSchema.shape.display_name,
  username: z.string().trim().regex(/^@?\w{3,24}$/, "Use 3 to 24 letters, numbers or underscores."),
  city: z.string().trim().max(60, "Use at most 60 characters."),
  state_code: z.string(),
  pin_code: z.union([z.literal(""), pin]),
});

export const addressSchema = z.object({
  recipient_name: z.string().trim().min(2, "Enter the name for the parcel."),
  phone: z.string().trim().min(10, "Enter a 10-digit Indian mobile number."),
  line1: z.string().trim().min(3, "Enter the flat, house or building."),
  line2: z.string().trim().max(120, "Use at most 120 characters."),
  landmark: z.string().trim().max(120, "Use at most 120 characters."),
  city: z.string().trim().min(2, "Enter the city or town."),
  state_code: z.string().min(1, "Choose a state."),
  pin_code: pin,
  is_default: z.boolean(),
});

export const wishlistSchema = z.object({
  items: z.array(
    z
      .object({
        title: z.string().trim().max(120, "Use at most 120 characters."),
        url: z.string().trim(),
        note: z.string().trim().max(200, "Use at most 200 characters."),
      })
      .refine((idea) => idea.title.length >= 2 || !(idea.title || idea.url || idea.note), {
        path: ["title"],
        message: "Say what it is.",
      }),
  ),
  avoid: z.string().trim().max(500, "Use at most 500 characters."),
  note: z.string().trim().max(500, "Use at most 500 characters."),
});

// ── Mail clubs ──

const mailTo = addressSchema.omit({ is_default: true });
export const clubAddressSchema = mailTo;
export const joinSchema = mailTo.extend({
  email,
  agreed: z.boolean().refine(Boolean, "Tick this so the club can post to you."),
});

const rupees = z
  .string()
  .trim()
  .regex(/^\d{1,6}(\.\d{1,2})?$/, "Enter an amount like 399.")
  .refine((value) => Number(value) >= 1, "Enter at least ₹1.");
const upTo = (most: number) => z.string().trim().max(most, `Use at most ${most} characters.`);

export const clubSchema = z.object({
  name: upTo(80).min(3, "Use at least 3 characters."),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/, "Use 3 to 30 letters, numbers or hyphens."),
  tagline: upTo(120),
  about: upTo(600),
  price: rupees,
  price_note: upTo(120),
  payment_url: z.string().trim().min(1, "Paste your Razorpay link."),
  instagram: upTo(100),
  color: z.enum(["forest", "berry", "gold", "ink", "plum"]),
  refund_policy: upTo(500),
  lost_policy: upTo(500),
  wait_days: z.coerce.number<string | number>("Enter a number of days.").int().min(5, "Use at least 5 days.").max(60, "Use at most 60 days."),
  accepting: z.boolean(),
  reminders: z.boolean(),
});

export const clubBoxSchema = z
  .object({
    title: upTo(80).min(3, "Use at least 3 characters."),
    description: upTo(600),
    items: z.string(),
    closes_on: z.string().min(1, "Choose a day."),
    posts_on: z.string().min(1, "Choose a day."),
  })
  .refine((box) => !box.closes_on || !box.posts_on || box.posts_on > box.closes_on, {
    path: ["posts_on"],
    message: "Choose a day after orders close.",
  });
