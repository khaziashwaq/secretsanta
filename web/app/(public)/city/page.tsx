import { Flag, Lock, PackageCheck, UserCheck } from "lucide-react";
import Link from "next/link";
import { StampSheet } from "@/components/box/stamp-sheet";
import { HiddenName, LabelLine, Parcel, Stamp } from "@/components/brand/parcel";
import { LandingExchanges } from "@/components/exchange/landing-exchanges";
import { PriceBreakdown } from "@/components/money/price-breakdown";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { formatPaise } from "@/lib/money";
import { boxMap } from "@/lib/open-exchanges";
import { speedPost } from "@/lib/tariff";

const steps = [
  ["Join an exchange", "Pick a theme you like, then vote on the budget. Around ₹300 goes a long way."],
  ["Pack your city", "Fill a small box with things from where you live, and add a photo. Only packed boxes are matched."],
  ["Post it to a stranger", "We match you with someone and show you where it goes. They don't see who you are."],
  ["Open theirs", "A box from someone else's city arrives at your door. Then everyone gets to guess where it came from."],
];

const ideas = [
  ["Something you'd smell first", "Soap, incense, filter coffee, a sachet of masala"],
  ["Something with your script on it", "A matchbox, a bus ticket, a local newspaper"],
  ["Something from one shop", "The one you've gone to since you were six"],
  ["Something you wrote", "Your favourite street, and what to eat there"],
] as const;

const safety = [
  [PackageCheck, "Everyone packs first", "You're matched only once your box is packed and photographed, so nobody can sign up just to receive."],
  [Lock, "Your address stays private", "It's encrypted. Only the person sending to you can open it, to post your box. We record each time, and erase their copy when the exchange ends."],
  [Flag, "Not sending has a cost", "Senders add a tracking number. Anyone who never sends can't join another exchange until they've put it right, and their profile says so."],
  [UserCheck, "Someone steps in", "If your box is never sent, we ask a volunteer to pack you another. You can also block or report anyone."],
] as const;

const questions = [
  { question: "How do I know I'll get a box?", answer: "We can't promise it, because boxes come from real people. But everyone you could be matched with has shown us a packed box, and if yours still isn't sent, we ask a volunteer from the same exchange to step in." },
  { question: "What can't I put in?", answer: "Homemade food, anything that spoils, alcohol, tobacco, medicines, batteries, cash or plants. Food has to be factory-sealed and in date. If a courier refuses it, leave it out." },
  { question: "Who pays for what?", answer: "You buy what goes in your box and pay its postage at the counter. You never pay us anything, and there's no deposit." },
  { question: "Who sees the photo of my box?", answer: "Our administrators check it. If you agree, everyone else can see it once your box has arrived, so they can guess where it's from. Your name is never on it." },
  { question: "What if the budget is more than I wanted?", answer: "After voting closes you have at least three days to leave, with no penalty. If a vote is tied, the lower budget wins." },
  { question: "What if I'm allergic to something?", answer: "Write it on your page of things you like and avoid. Whoever sends to you sees it before they post, and can take something out. Always read the labels yourself too." },
  { question: "Can I run one just for people I know?", answer: "Yes. Make the exchange private when you create it, then share its invitation link." },
];

export default function LandingPage() {
  return (
    <div className="grid gap-20 sm:gap-28">
      <section className="shell grid items-center gap-12 pt-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <h1 className="sm:text-6xl">Send your city to a stranger.</h1>
          <p className="mt-5 max-w-[38ch] text-xl">
            Pack a small box of the place you live. Someone you&apos;ve never met opens it, and a box from their city comes
            to you.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><Link href="/explore">Explore Exchanges</Link></Button>
            <Button asChild variant="secondary"><Link href="/exchanges/new">Create an Exchange</Link></Button>
          </div>
        </div>
        <Parcel className="-rotate-[1.6deg]">
          <Stamp>A whole<br />city<br />inside</Stamp>
          <dl className="grid gap-4">
            <LabelLine name="To">A stranger<br />in Madurai</LabelLine>
            <LabelLine name="From"><HiddenName animate /></LabelLine>
            <LabelLine name="Contents">Smoked tea, a bus ticket,<br />a street worth walking</LabelLine>
          </dl>
        </Parcel>
      </section>

      <section id="how-it-works" className="shell">
        <h2>How it works</h2>
        <ol className="mt-7 grid gap-x-7 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([title, text], i) => (
            <li key={title} className="border-t-3 border-forest pt-3">
              <span aria-hidden className="wide text-3xl font-bold text-berry">{i + 1}</span>
              <h3>{title}</h3>
              <p className="mt-1 text-mute">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <Stamps />

      <section className="shell grid gap-12">
        <LandingExchanges />
      </section>

      <section className="shell">
        <h2>What goes in a city</h2>
        <p className="mt-2 max-w-[62ch] text-mute">Four small things are plenty. Skip the souvenir shop.</p>
        <dl className="mt-6 grid border-t border-line sm:grid-cols-2 sm:gap-x-12">
          {ideas.map(([title, idea]) => (
            <div key={title} className="border-b border-line py-4">
              <dt className="text-xl font-semibold text-forest">{title}</dt>
              <dd>{idea}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="postage" className="bg-forest-soft py-16 sm:py-20">
        <div className="shell grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="max-w-[58ch]">
            <h2>Know the postage before you join</h2>
            <p className="mt-4">
              Postage is a real part of the cost, so we show it from the start. These are India Post&apos;s own
              published prices, not our guess.
            </p>
            <p className="mt-4">
              Once you know where your box is going, you&apos;ll see the price for that route. You pay at the post
              office. We never touch the money, and we don&apos;t add a fee.
            </p>
          </div>
          <PriceBreakdown
            estimated
            giftBudget={30000}
            shipping={{ from: speedPost.upTo500g.withinState, to: speedPost.upTo500g.otherStates }}
            priceKind="published_tariff"
            tax={null}
            platformFee={0}
            footnote={
              <>
                Postage for a box up to 500 g, within a state or to another, from{" "}
                <a href={speedPost.source} className="underline underline-offset-3">India Post&apos;s Speed Post tariff</a>{" "}
                of {speedPost.effective}. Up to 1 kg it&apos;s {formatPaise(10100)} to {formatPaise(14300)}. GST is extra.
              </>
            }
          />
        </div>
      </section>

      <section id="staying-safe" className="shell">
        <h2>Strangers, but safely</h2>
        <ul className="mt-7 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {safety.map(([Icon, title, text]) => (
            <li key={title} className="flex gap-4">
              <Icon className="mt-0.5 size-7 shrink-0 text-berry" strokeWidth={1.75} aria-hidden />
              <div>
                <h3>{title}</h3>
                <p className="mt-1 max-w-[52ch] text-mute">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="questions" className="shell grid gap-6 lg:grid-cols-[1fr_2fr]">
        <h2>Questions people ask</h2>
        <Accordion items={questions} />
      </section>
    </div>
  );
}

/** Fills up as boxes arrive. Before the first one, every stamp is honestly blank. */
async function Stamps() {
  const map = await boxMap();
  const total = map?.total ?? 0;
  const lit = map?.states.length ?? 0;
  return (
    <section className="shell grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
      <div className="max-w-[50ch]">
        <h2>{total ? `${lit} of 36 stamps collected` : "Thirty-six stamps to collect"}</h2>
        <p className="mt-4">
          {total
            ? `${total === 1 ? "One box has" : `${total} boxes have`} reached a stranger so far. A state gets its stamp when the first box from there arrives.`
            : "Every state and union territory gets its stamp when the first box from there reaches a stranger. None has yet, so yours could be the first."}
        </p>
        <p className="mt-4"><Link href="/boxes" className="font-semibold underline underline-offset-4">Guess where the boxes are from</Link></p>
      </div>
      <StampSheet counts={Object.fromEntries((map?.states ?? []).map((s) => [s.state_code, s.boxes]))} />
    </section>
  );
}
