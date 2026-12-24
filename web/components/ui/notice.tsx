import { cn } from "@/lib/utils";

const tones = {
  info: "bg-gold-soft text-ink",
  success: "bg-forest-soft text-forest-deep",
  problem: "bg-berry-soft text-[#7a2020]",
};

/** `live` announces the message to screen readers when it appears. */
export function Notice({
  tone = "info", live, className, children,
}: { tone?: keyof typeof tones; live?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div role={live ? (tone === "problem" ? "alert" : "status") : undefined} className={cn("rounded-[10px] px-4 py-3", tones[tone], className)}>
      {children}
    </div>
  );
}
