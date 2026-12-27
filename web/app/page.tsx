import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClubHeader } from "@/components/club/header";
import { StartButton } from "@/components/club/start-button";
import { Accordion } from "@/components/ui/accordion";
import { brand, clubBrand } from "@/config/brand";

const title = `${clubBrand.name}: ${clubBrand.tagline.toLowerCase()}`;
export const metadata: Metadata = {
  title: { absolute: title },
  description: clubBrand.description,
  openGraph: { title, description: clubBrand.description, siteName: clubBrand.name },
  twitter: { card: "summary_large_image", title, description: clubBrand.description },
};

const jobs = [
  ["Making a new order form and sharing a new link every month", "One link in your bio. When orders close, the page moves to your next box by itself."],
  ["Copying addresses out of forms and Instagram messages", "Members type their own address, and change it themselves when they move."],
  ["Writing labels by hand", "Print them, ten to a page, for everyone who has paid."],
  ["Answering “has mine been posted?”", "Tick someone as posted and they get an email, with the tracking number if there is one."],
  ["Working out what to post on Instagram", "Your photos become a month of pictures and captions, each with a day to share it."],
] as const;

const month = [
  ["Add the box", "Name it, say when orders close, and add a few photos. Your page is ready."],
  ["Share a post now and then", "We email you on the right days. The picture and the words are waiting."],
  ["Orders close", "Your page moves on. Check who paid on Razorpay and tick them off."],
  ["Pack and post", "Print the labels, tick each envelope as it goes, and everyone is told."],
] as const;

const questions = [
  { question: "How do I get paid?", answer: "Straight from your members, through your own Razorpay link. We never hold your money. For now you check who has paid and tick them off yourself." },
  { question: "What does it cost?", answer: `Nothing for a club of up to ${clubBrand.freeMembers} active members. Above that it's ${clubBrand.planPrice}, however big you get. We don't take a share of what your members pay you. If you started your club before we set a price, it stays free.` },
  { question: "Will it find members for me?", answer: "No, and we won't pretend it does. It gives people who find you a page that's never out of date, and it makes your posts quicker to share." },
  { question: "Is the artwork made by AI?", answer: "No. The pictures are laid out from your own photos and your own words. Nothing is invented." },
  { question: "Who can see my members' addresses?", answer: "You can, once someone has paid, so you can post to them. They're encrypted, they never appear on your page, and we erase them 60 days after someone cancels." },
  { question: "Can people outside India join?", answer: "Not yet. Addresses need an Indian PIN code and mobile number." },
];

export default function ClubsPage() {
  return (
    <>
      <Suspense><ClubHeader /></Suspense>
      <main id="main" className="grid flex-1 gap-20 pb-20 sm:gap-24">
        <section className="shell grid items-center gap-12 pt-6 sm:pt-12 lg:grid-cols-[1fr_1.05fr]">
          <div>
            <h1 className="sm:text-6xl">You make the mail. We&apos;ll keep the list.</h1>
            <p className="mt-5 max-w-[42ch] text-xl">
              {clubBrand.name} is for people who run a mail club in India: your page, your members, your labels and your posts, in one place.
            </p>
            <div className="mt-8"><StartButton /></div>
            <p className="mt-3 text-mute">Free for clubs of up to {clubBrand.freeMembers} members, then {clubBrand.planPrice}. You need a Razorpay link to take payments.</p>
          </div>
          <Envelope />
        </section>

        <section className="shell">
          <h2>What it takes off your hands</h2>
          <table className="mt-7 block w-full text-left sm:table">
            <thead className="sr-only sm:not-sr-only">
              <tr><th scope="col" className="w-[42%] pb-2 font-semibold text-berry">Now</th><th scope="col" className="pb-2 font-semibold text-forest">With {clubBrand.name}</th></tr>
            </thead>
            <tbody className="block border-t border-line sm:table-row-group">
              {jobs.map(([before, after]) => (
                <tr key={before} className="block border-b border-line py-4 sm:table-row">
                  <td className="block align-top text-mute sm:table-cell sm:py-4 sm:pr-10">{before}</td>
                  <td className="mt-1 block align-top text-lg font-medium sm:table-cell sm:py-4">{after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="bg-forest-soft py-16">
          <div className="shell">
            <h2>Your month</h2>
            <ol className="mt-7 grid gap-x-7 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {month.map(([name, text], i) => (
                <li key={name} className="border-t-3 border-forest pt-3">
                  <span aria-hidden className="wide text-3xl font-bold text-berry">{i + 1}</span>
                  <h3>{name}</h3>
                  <p className="mt-1">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="shell grid gap-6 lg:grid-cols-[1fr_2fr]">
          <h2>Questions owners ask</h2>
          <Accordion items={questions} />
        </section>
      </main>
      <footer className="border-t border-line">
        <p className="shell flex flex-wrap gap-x-6 py-6 text-mute [&_a]:py-1 [&_a]:underline [&_a]:underline-offset-4">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/city">{brand.name}, our box swap</Link>
        </p>
      </footer>
    </>
  );
}

/** An envelope with a made-up address, so nobody mistakes it for a real member's. */
function Envelope() {
  return (
    <div aria-hidden className="airmail rotate-1 rounded-md p-3.5 shadow-[0_18px_40px_-18px_#0006] sm:p-4">
      <div className="relative grid min-h-72 content-end rounded-sm bg-paper p-6 sm:min-h-80 sm:p-8">
        <p className="absolute top-6 left-6 text-mute sm:left-8">From your kitchen table</p>
        <div className="absolute top-5 right-5 w-28 drop-shadow-[0_0_1px_#0008] sm:w-32"><div className="perforated">
          <svg viewBox="0 0 80 96" className="block w-full">
            <rect width="80" height="96" fill="#1c4b36" />
            <circle cx="40" cy="34" r="15" fill="#c8932f" />
            <path d="M0 62 20 44l14 13 16-19 30 26v32H0Z" fill="#e3ebdd" />
            <path d="M0 76q20-12 40 0t40 0v20H0Z" fill="#a93636" />
          </svg>
        </div></div>
        <svg viewBox="0 0 190 110" className="absolute top-14 right-24 w-44 text-ink/55 sm:right-28" fill="none" stroke="currentColor" strokeWidth="2.5">
          <circle cx="50" cy="55" r="42" /><circle cx="50" cy="55" r="32" />
          {[34, 48, 62, 76].map((y) => <path key={y} d={`M98 ${y}q11-9 22 0t22 0 22 0 22 0`} />)}
          <text x="50" y="60" textAnchor="middle" fill="currentColor" stroke="none" fontSize="14" fontWeight="600">POSTED</text>
        </svg>
        <p className="text-xl leading-snug sm:text-2xl"><strong>Everyone who paid</strong><br />12 Every Correct Address<br />Printed, Not Handwritten</p>
      </div>
    </div>
  );
}
