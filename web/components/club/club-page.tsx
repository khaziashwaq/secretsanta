import Link from "next/link";
import { Suspense } from "react";
import { clubBrand } from "@/config/brand";
import { clubColors, type PublicBox, type PublicClub } from "@/lib/club";
import { formatDay } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { cn } from "@/lib/utils";
import { JoinForm } from "./join-form";

const photoUrl = (club: PublicClub, id: string) => `/api/v1/clubs/${club.slug}/photos/${id}`;

/** Gives everything inside it the club's own colour. */
export const clubStyle = (color: PublicClub["color"]) =>
  ({ "--club": clubColors[color].deep, "--club-soft": clubColors[color].soft }) as React.CSSProperties;

function Photo({ club, box, index = 0, className, eager }: { club: PublicClub; box: PublicBox; index?: number; className?: string; eager?: boolean }) {
  const photo = box.photos[index];
  if (!photo)
    return (
      <div className={cn("grid place-content-center bg-(--club-soft) p-4 text-center text-lg font-semibold text-(--club)", className)}>{box.title}</div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already resized, and served by the API
    <img src={photoUrl(club, photo.id)} alt={photo.caption || (index ? `${box.title}, a closer look` : `Everything in ${box.title}`)} loading={eager ? "eager" : "lazy"} className={cn("block w-full bg-(--club-soft) object-cover", className)} />
  );
}

export function ClubPage({ club }: { club: PublicClub }) {
  const { current, past } = club;
  return (
    <div style={clubStyle(club.color)} className="flex-1">
      <div aria-hidden className="airmail h-3" />
      <header className="shell pt-8 sm:pt-12">
        <h1 className="break-words text-(--club) sm:text-6xl">{club.name}</h1>
        {club.tagline && <p className="mt-3 max-w-[46ch] text-xl break-words">{club.tagline}</p>}
        {club.instagram && (
          <p className="mt-2">
            <a href={`https://www.instagram.com/${club.instagram}/`} rel="noreferrer" className="inline-block py-1 underline underline-offset-4">@{club.instagram} on Instagram</a>
          </p>
        )}
      </header>

      <main id="main" className="grid gap-16 pt-8 pb-20 sm:gap-20 sm:pt-10">
        <section className="shell grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          {current ? (
            <div>
              <div className="relative">
                <div className="perforated"><Photo club={club} box={current} eager className="aspect-[4/3]" /></div>
                <p className="absolute -right-1 -bottom-7 grid size-28 -rotate-12 place-content-center rounded-full border-3 border-(--club) bg-paper text-center leading-tight text-(--club) sm:right-4 sm:size-32">
                  <span>Order by</span>
                  <strong className="text-2xl sm:text-3xl">{formatDay(current.closes_on)}</strong>
                </p>
              </div>
              {current.photos.length > 1 && (
                <ul className="mt-9 grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {current.photos.slice(1).map((photo, i) => (
                    <li key={photo.id}><Photo club={club} box={current} index={i + 1} className="aspect-square rounded-sm" /></li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="rounded-md bg-(--club-soft) p-8 sm:p-12">
              <h2 className="text-(--club)">The next box is being made</h2>
              <p className="mt-3 max-w-[44ch] text-lg">
                {club.accepting ? "It hasn't been announced yet. Join now and you're on the list for it." : "It hasn't been announced yet. Check back soon."}
              </p>
            </div>
          )}
          <div>
            {current && (
              <>
                <h2 className="break-words">{current.title}</h2>
                {current.description && <p className="mt-3 max-w-[60ch] text-lg break-words">{current.description}</p>}
                {current.items.length > 0 && (
                  <>
                    <h3 className="mt-6">Inside the envelope</h3>
                    <ul className="mt-2 columns-2 gap-6 [&>li]:break-inside-avoid [&>li]:py-0.5">
                      {current.items.map((item, i) => <li key={i} className="break-words">{item}</li>)}
                    </ul>
                  </>
                )}
              </>
            )}
            <p className={cn(current && "mt-7 border-t border-line pt-5")}>
              <strong className="text-3xl">{formatPaise(club.price_paise)}</strong> a month{club.price_note && `, ${club.price_note}`}
            </p>
            {current && <p className="mt-1">Posted from {formatDay(current.posts_on)}.</p>}
            {club.accepting ? (
              <a href="#join" className="mt-5 inline-flex min-h-12 items-center rounded-[10px] bg-(--club) px-6 font-semibold text-white hover:brightness-90">Join {club.name}</a>
            ) : (
              <p className="mt-5 rounded-[10px] bg-(--club-soft) px-4 py-3">Not taking new members right now.</p>
            )}
          </div>
        </section>

        {club.about && (
          <section className="shell">
            <h2>Who makes it</h2>
            <p className="mt-3 max-w-[65ch] text-lg break-words">{club.about}</p>
          </section>
        )}

        {past.length > 0 && (
          <section className="bg-(--club-soft) py-14">
            <div className="shell">
              <h2>What&apos;s been posted so far</h2>
              <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
                {past.map((box) => (
                  <li key={box.id}>
                    <div className="perforated"><Photo club={club} box={box} className="aspect-square" /></div>
                    <p className="mt-2 font-semibold break-words">{box.title}</p>
                    <p>{new Date(box.posts_on).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {club.accepting && (
          <section id="join" className="shell scroll-mt-6">
            <h2>Join {club.name}</h2>
            <p className="mt-2 max-w-[60ch] text-lg">
              Tell {club.name} where to post, then pay them on Razorpay.
              {current && ` Pay by ${formatDay(current.closes_on)} to get ${current.title}.`}
            </p>
            <JoinForm slug={club.slug} name={club.name} />
          </section>
        )}

        <section className="shell grid gap-x-12 gap-y-7 sm:grid-cols-2">
          <h2 className="sm:col-span-2">Good to know</h2>
          <div>
            <h3>If your mail doesn&apos;t arrive</h3>
            <p className="mt-1 break-words">{club.lost_policy || "This club hasn't written a rule for lost mail. Ask them before you join."}</p>
            <p className="mt-1">You can report it from your membership page {club.wait_days} days after posting.</p>
          </div>
          <div>
            <h3>Refunds</h3>
            <p className="mt-1 break-words">{club.refund_policy || "This club hasn't written a refund rule. Ask them before you join."}</p>
          </div>
          <div>
            <h3>Pausing or cancelling</h3>
            <p className="mt-1">Use the private link in the email you got when you joined. If you pay automatically, stop that in Razorpay too.</p>
          </div>
          <div>
            <h3>Already a member?</h3>
            <p className="mt-1"><Link href={`/c/${club.slug}/member`} className="inline-block py-1 underline underline-offset-4">Get your private link again</Link></p>
          </div>
        </section>
      </main>
      <Suspense><MadeWith /></Suspense>
    </div>
  );
}

export function MadeWith() {
  return (
    <footer className="border-t border-line">
      <p className="shell flex flex-wrap gap-x-6 gap-y-1 py-6 text-mute">
        <Link href="/clubs" className="py-1 underline underline-offset-4">Made with {clubBrand.name}</Link>
        <Link href="/privacy" className="py-1 underline underline-offset-4">Privacy</Link>
        <Link href="/terms" className="py-1 underline underline-offset-4">Terms</Link>
      </p>
    </footer>
  );
}
