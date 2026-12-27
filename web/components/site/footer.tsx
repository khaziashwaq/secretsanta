import Link from "next/link";
import { brand } from "@/config/brand";

export function Footer() {
  return (
    <footer className="mt-auto bg-forest-deep text-cream">
      <div className="shell flex flex-wrap justify-between gap-x-12 gap-y-6 py-10">
        <div className="max-w-[34ch]">
          <p className="wide text-xl font-bold">{brand.name}</p>
          <p className="mt-1">{brand.tagline}.</p>
        </div>
        <ul className="grid gap-x-10 gap-y-1 sm:grid-cols-2 [&_a]:inline-block [&_a]:py-1 [&_a]:underline-offset-4 [&_a:hover]:underline">
          <li><Link href="/explore">Explore exchanges</Link></li>
          <li><Link href="/boxes">Guess the city</Link></li>
          <li><Link href="/">Run a mail club</Link></li>
          <li><Link href="/city#staying-safe">Staying safe</Link></li>
          <li><Link href="/city#questions">Questions</Link></li>
          <li><Link href="/privacy">Privacy</Link></li>
          <li><Link href="/terms">Terms</Link></li>
          <li><a href={`mailto:${brand.supportEmail}`}>Contact us</a></li>
        </ul>
      </div>
    </footer>
  );
}
