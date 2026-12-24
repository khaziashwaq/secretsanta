import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Create an exchange" };

export default function CreateExchangePage() {
  return (
    <div className="shell max-w-3xl pt-6">
      <h1>You&apos;ll be able to create an exchange soon</h1>
      <p className="mt-4 text-lg">We&apos;re building this next. When it opens, you&apos;ll choose:</p>
      <ul className="mt-4 grid list-disc gap-2 pl-6 text-lg">
        <li>a name, a theme and a cover</li>
        <li>how many people can join, and from where</li>
        <li>two to five budgets for people to vote on</li>
        <li>the dates for joining, matching and sending</li>
        <li>whether anyone can find it, or only people with your link</li>
      </ul>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild><Link href="/register">Sign up to be ready</Link></Button>
        <Button asChild variant="secondary"><Link href="/explore">See sample exchanges</Link></Button>
      </div>
    </div>
  );
}
