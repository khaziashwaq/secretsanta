import type { Metadata } from "next";
import { Wall } from "@/components/box/wall";

export const metadata: Metadata = {
  title: "Guess the city",
  description: "Real boxes that strangers packed and posted to each other. Look inside, read the clue, and guess where each one is from.",
};

export default function BoxesPage() {
  return (
    <div className="shell pt-6">
      <h1>Where is this box from?</h1>
      <p className="mt-4 mb-10 max-w-[60ch] text-lg">Each of these was packed by one stranger and opened by another. Look inside, then guess the state.</p>
      <Wall />
    </div>
  );
}
