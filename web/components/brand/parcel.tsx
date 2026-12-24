import { cn } from "@/lib/utils";

/**
 * A sender nobody is allowed to know. The words underneath are a fixed phrase, never real data:
 * the API does not send a Santa's name, so there is nothing to uncover.
 */
export function HiddenName({ animate = false }: { animate?: boolean }) {
  return (
    <span>
      <span aria-hidden className={cn("redact mx-[0.3em] select-none", animate && "redact-once")}>
        Someone kind
      </span>
      <span className="sr-only">Hidden until they choose to tell</span>
    </span>
  );
}

export function Parcel({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "relative rounded-md bg-kraft px-5 py-9 shadow-[0_22px_0_-10px_var(--color-kraft-deep)] sm:px-8 sm:py-11",
        "before:absolute before:inset-y-0 before:left-[47%] before:w-[6%] before:bg-kraft-deep/40",
        className,
      )}
    >
      <div className="relative rounded-sm bg-paper p-5 sm:p-6">{children}</div>
    </div>
  );
}

export function LabelLine({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-mute">{name}</dt>
      <dd className="text-xl leading-snug font-semibold sm:text-2xl">{children}</dd>
    </div>
  );
}

export function Stamp({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute top-4 right-4 grid h-22 w-19 place-content-center bg-berry text-center leading-tight font-bold text-white outline-[5px] -outline-offset-3 outline-paper outline-dotted">
      {children}
    </div>
  );
}
