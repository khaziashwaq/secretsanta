import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] border-2 px-5 text-center font-semibold transition-colors disabled:opacity-60 aria-busy:opacity-80",
  {
    variants: {
      variant: {
        primary: "border-forest bg-forest text-white hover:border-forest-deep hover:bg-forest-deep",
        secondary: "border-forest text-forest hover:bg-forest-soft",
        danger: "border-berry bg-berry text-white hover:bg-[#8e2b2b]",
        quiet: "border-transparent px-2 text-forest underline underline-offset-4 hover:decoration-2",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type Props = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; busy?: boolean };

export function Button({ className, variant, asChild, busy, type = "button", children, ...props }: Props) {
  const classes = cn(buttonVariants({ variant }), className);
  if (asChild) return <Slot.Root className={classes}>{children}</Slot.Root>;
  return (
    <button
      {...props}
      type={type}
      className={classes}
      aria-busy={busy || undefined}
      // Stays focusable while busy; a second click does nothing.
      onClick={busy ? (event) => event.preventDefault() : props.onClick}
    >
      {children}
    </button>
  );
}
