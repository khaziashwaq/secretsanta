import { addAmounts, formatAmount, type Paise } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Where a postage figure came from. Required, so an unlabelled price does not compile. */
export type PriceKind = "illustrative" | "simulated" | "published_tariff" | "live_quote";

const kinds: Record<PriceKind, { label: string; className: string }> = {
  illustrative: { label: "Example", className: "bg-gold-soft text-gold-ink" },
  simulated: { label: "Simulated price", className: "bg-gold-soft text-gold-ink" },
  published_tariff: { label: "Published tariff", className: "bg-forest-soft text-forest" },
  live_quote: { label: "Courier quote", className: "bg-forest-soft text-forest" },
};

export function PriceSourceTag({ kind }: { kind: PriceKind }) {
  const { label, className } = kinds[kind];
  return (
    <span className={cn("inline-block rounded px-2 text-sm font-semibold whitespace-nowrap", className)}>{label}</span>
  );
}

type Props = {
  giftBudget: Paise;
  shipping: Paise;
  priceKind: PriceKind;
  /** null means the courier did not state it, which is not the same as zero. */
  tax: Paise | null;
  platformFee: Paise;
  estimated?: boolean;
  footnote?: React.ReactNode;
};

export function PriceBreakdown({ giftBudget, shipping, priceKind, tax, platformFee, estimated, footnote }: Props) {
  const total = [shipping, tax ?? 0, platformFee].reduce(addAmounts, giftBudget);
  const row = "flex items-baseline justify-between gap-4 py-2";
  return (
    <div className="rounded border border-line bg-paper px-5 py-4 tabular-nums">
      <dl>
        <div className={row}>
          <dt>Things in the box</dt>
          <dd className="font-semibold">{formatAmount(giftBudget)}</dd>
        </div>
        <div className={cn(row, "border-t border-dashed border-line")}>
          <dt className="flex flex-wrap items-baseline gap-x-2">
            Postage <PriceSourceTag kind={priceKind} />
          </dt>
          <dd className="text-right font-semibold">{formatAmount(shipping)}</dd>
        </div>
        <div className={cn(row, "border-t border-dashed border-line")}>
          <dt>Tax on postage</dt>
          <dd className="text-right font-semibold">{tax === null ? "Extra, not stated" : formatAmount(tax)}</dd>
        </div>
        <div className={cn(row, "border-t border-dashed border-line")}>
          <dt>Platform fee</dt>
          <dd className="font-semibold">{formatAmount(platformFee)}</dd>
        </div>
        <div className={cn(row, "border-t-2 border-ink text-lg font-bold")}>
          <dt>{estimated ? "Likely total" : "Total"}</dt>
          <dd className="text-right">
            {formatAmount(total)}
            {tax === null && " + tax"}
          </dd>
        </div>
      </dl>
      {footnote && <p className="pt-1 text-base text-mute">{footnote}</p>}
    </div>
  );
}
