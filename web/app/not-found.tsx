import Link from "next/link";
import { ClubHeader } from "@/components/club/header";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <>
      <ClubHeader />
      <main id="main" className="shell flex-1 pt-6">
        <h1>Return to sender</h1>
        <p className="mt-4 text-lg">There&apos;s no page at this address.</p>
        <Button asChild className="mt-6"><Link href="/">Go to the home page</Link></Button>
      </main>
    </>
  );
}
