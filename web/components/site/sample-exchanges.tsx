import { Cover } from "@/components/brand/covers";
import type { CoverKey } from "@/lib/catalog";
import { cn } from "@/lib/utils";

type Sample = { name: string; cover: CoverKey; description: string; size: string; budgets: string };

const openSamples: Sample[] = [
  { name: "India, Sent by Strangers", cover: "parcels", description: "A box from anywhere, for Republic Day. What would you want someone to know about your city?", size: "Up to 100 people", budgets: "₹200, ₹300 or ₹500" },
  { name: "Nothing Over ₹50", cover: "stationery", description: "Bus tickets, matchboxes, that one biscuit. Small things only.", size: "Up to 30 people", budgets: "₹200 or ₹300" },
  { name: "Smells Like Home", cover: "coffee", description: "Soap, spices, incense, coffee. Someone should know it with their eyes shut.", size: "Up to 24 people", budgets: "₹300 or ₹500" },
];
const laterSamples: Sample[] = [
  { name: "All From One Street", cover: "handmade", description: "Pick a street you love and buy everything there.", size: "Up to 40 people", budgets: "₹300 or ₹500" },
  { name: "My Childhood in a Box", cover: "sweets", description: "The sweets, toys and comics you grew up with, for someone who grew up elsewhere.", size: "Up to 50 people", budgets: "₹200 to ₹500" },
];

function Card({ sample, className }: { sample: Sample; className?: string }) {
  return (
    <li className={cn("overflow-hidden rounded-2xl border border-line bg-paper", className)}>
      <Cover name={sample.cover} className="h-32 w-full" />
      <div className="grid gap-1.5 p-5">
        <h3>{sample.name}</h3>
        <p>{sample.description}</p>
        <p className="text-base text-mute">
          {sample.size}. Vote on {sample.budgets}.
        </p>
      </div>
    </li>
  );
}

export function SampleExchanges() {
  return (
    <div className="grid gap-4">
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
        {openSamples.map((sample, i) => <Card key={sample.name} sample={sample} className={i === 0 ? "md:max-lg:col-span-2" : undefined} />)}
      </ul>
      <ul className="grid gap-4 md:grid-cols-2">
        {laterSamples.map((sample) => <Card key={sample.name} sample={sample} />)}
      </ul>
    </div>
  );
}
