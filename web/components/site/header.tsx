"use client";

import { Menu, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { useSession } from "@/lib/use-session";

const publicLinks = [
  ["/explore", "Explore exchanges"],
  ["/boxes", "Guess the city"],
  ["/city#how-it-works", "How it works"],
] as const;
const memberLinks = [
  ["/home", "Home"],
  ["/explore", "Explore exchanges"],
  ["/boxes", "Guess the city"],
  ["/profile", "Profile"],
  ["/addresses", "Addresses"],
  ["/account", "Account"],
] as const;

type MenuLinkProps = { href: string; current?: boolean; onClick: () => void; children: string };

function MenuLink({ href, current, onClick, children }: MenuLinkProps) {
  return (
    <Link
      href={href as Route}
      aria-current={current ? "page" : undefined}
      className="py-2.5 underline-offset-8 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline"
      onClick={onClick}
    >
      {children}
    </Link>
  );
}

/** Kept apart because the path is unknown while pages with a changing address are prerendered. */
function CurrentLink(props: MenuLinkProps) {
  return <MenuLink {...props} current={usePathname() === props.href} />;
}

/** `memberArea` leaves out the sign-up links while we are still checking who this is. */
export function Header({ memberArea = false }: { memberArea?: boolean }) {
  const { status } = useSession();
  const [open, setOpen] = useState(false);
  const member = status === "signed_in";
  const links = member || memberArea ? memberLinks : publicLinks;

  return (
    <header className="shell py-4">
      <nav aria-label="Main" className="flex flex-wrap items-center justify-between gap-x-6">
        <Link href={member ? "/home" : "/city"} className="wide py-2 text-2xl font-bold text-forest" onClick={() => setOpen(false)}>
          {brand.name}
        </Link>
        <button
          type="button"
          className="-mr-2 grid size-12 place-items-center md:hidden"
          aria-expanded={open}
          aria-controls="menu"
          onClick={() => setOpen(!open)}
        >
          <span className="sr-only">Menu</span>
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
        <div
          id="menu"
          className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 border-t border-line pt-3 pb-4 md:flex md:w-auto md:flex-row md:items-center md:gap-6 md:border-0 md:p-0`}
        >
          {links.map(([href, label]) => (
            <Suspense key={href} fallback={<MenuLink href={href} onClick={() => setOpen(false)}>{label}</MenuLink>}>
              <CurrentLink href={href} onClick={() => setOpen(false)}>{label}</CurrentLink>
            </Suspense>
          ))}
          {!member && !memberArea && (
            <div className="flex gap-3 pt-2 md:pt-0">
              <Button asChild variant="secondary" className="min-h-11">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild className="min-h-11">
                <Link href="/register">Sign up</Link>
              </Button>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
