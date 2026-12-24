import { Cover } from "@/components/brand/covers";
import type { CoverKey } from "@/lib/catalog";
import { cn } from "@/lib/utils";

type Sample = { name: string; cover: CoverKey; description: string; size: string; budgets: string };

const openSamples: Sample[] = [
  { name: "New Year, New Stranger", cover: "parcels", description: "A small surprise to start the year. Anyone in India can join.", size: "Up to 50 people", budgets: "₹300, ₹500 or ₹750" },
  { name: "Book Lovers Secret Santa", cover: "books", description: "One book you'd press into anyone's hands.", size: "Up to 30 people", budgets: "₹300 or ₹500" },
  { name: "Coffee Lovers Exchange", cover: "coffee", description: "Beans, brews and small-batch finds.", size: "Up to 24 people", budgets: "₹500 or ₹750" },
];
const laterSamples: Sample[] = [
  { name: "Stationery Exchange", cover: "stationery", description: "Good paper, better pens, and a handwritten note.", size: "Up to 40 people", budgets: "₹300 or ₹500" },
  { name: "Random Strangers Gift Exchange", cover: "strangers", description: "No theme and no hints. Just their wishlist and your imagination.", size: "Up to 100 people", budgets: "₹300 to ₹1,000" },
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

export function OpenSamples() {
  return (
    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
      {openSamples.map((sample, i) => (
        <Card key={sample.name} sample={sample} className={i === 0 ? "md:max-lg:col-span-2" : undefined} />
      ))}
    </ul>
  );
}

export function LaterSamples() {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {laterSamples.map((sample) => (
        <Card key={sample.name} sample={sample} />
      ))}
    </ul>
  );
}
