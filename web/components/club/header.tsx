"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clubBrand } from "@/config/brand";
import { useSession } from "@/lib/use-session";

const links = [
  ["/club", "Boxes"],
  ["/club/members", "Members"],
  ["/club/settings", "Settings"],
  ["/account", "Account"],
] as const;

export function ClubHeader({ owner = false }: { owner?: boolean }) {
  const { status } = useSession();
  const pathname = usePathname();
  const isHere = (href: string) => (href === "/club" ? pathname === href || pathname.startsWith("/club/boxes") : pathname === href);
  return (
    <header className="print:hidden">
      <div aria-hidden className="airmail h-2" />
      <nav aria-label="Main" className="shell flex flex-wrap items-center justify-between gap-x-6 py-3">
        <Link href={owner ? "/club" : "/clubs"} className="wide py-2 text-2xl font-bold text-forest">{clubBrand.name}</Link>
        {owner ? (
          <div className="-mx-2 flex flex-wrap">
            {links.map(([href, label]) => (
              <Link key={href} href={href} aria-current={isHere(href) ? "page" : undefined} className="px-2 py-2.5 underline-offset-8 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline sm:px-3">
                {label}
              </Link>
            ))}
          </div>
        ) : (
          <Link href={(status === "signed_in" ? "/club" : "/login?next=/club") as Route} className="py-2.5 font-semibold underline underline-offset-4">
            {status === "signed_in" ? "Your club" : "Log in"}
          </Link>
        )}
      </nav>
    </header>
  );
}
