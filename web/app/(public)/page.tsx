import { EyeOff, Flag, Lock, UserCheck } from "lucide-react";
import Link from "next/link";
import { HiddenName, LabelLine, Parcel, Stamp } from "@/components/brand/parcel";
import { LandingExchanges } from "@/components/exchange/landing-exchanges";
import { PriceBreakdown } from "@/components/money/price-breakdown";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { formatPaise } from "@/lib/money";
import { speedPost } from "@/lib/tariff";

const steps = [
  ["Join an exchange", "Pick a theme you like. See the likely cost before you commit."],
  ["Vote on the budget", "Everyone gets one vote. If the result is too much for you, leave before matching."],
  ["Meet your recipient", "You see their wishlist. They don't see you."],
  ["Send your gift", "Post it at any post office, tell us it's on its way, and wait for the thank-you."],
];

const budgets = [
  [30000, "A paperback, or good chocolate and a note"],
  [50000, "A notebook and pen, or a bag of fresh coffee"],
  [75000, "A small plant pot, or a boxed game"],
  [100000, "Something handmade, or a few little things together"],
] as const;

const safety = [
  [Lock, "Your address stays private", "It's encrypted. Only your own Santa can open it, to post your gift. We record each time, and erase their copy when the exchange ends."],
  [EyeOff, "Display names only", "Nobody sees your legal name, email or phone number on your profile. Your Santa gets a name and number for the parcel, never your email."],
  [UserCheck, "Adults with confirmed email", "Everyone is 18 or over and confirms their email before joining an exchange."],
  [Flag, "Help if something goes wrong", "Block or report anyone. If your gift never gets sent, we ask a volunteer to step in as your backup Santa."],
] as const;

const questions = [
  { question: "How do I know I'll get a gift?", answer: "We can't promise it, because gifts come from real people. We set a sending deadline and send reminders. If someone still doesn't send theirs, we ask a volunteer from the same exchange to step in." },
  { question: "Who pays for what?", answer: "You buy the gift you send and pay its postage at the counter. You never pay us anything, and there's no deposit." },
  { question: "What if the budget is more than I wanted?", answer: "After voting closes you have at least 24 hours to leave, with no penalty. You can also set a private limit, and we'll warn you before anything goes over it." },
  { question: "What happens if there's a tie?", answer: "The lower budget wins, so fewer people are priced out." },
  { question: "Will my recipient find out who I am?", answer: "We never tell them. A courier may want a sender's name on the parcel, so use your initials if you'd like to stay a mystery. You can always sign the note." },
  { question: "Can I run one just for people I know?", answer: "Yes. Make the exchange private when you create it, then share its invitation link." },
];

export default function LandingPage() {
  return (
    <div className="grid gap-20 sm:gap-28">
      <section className="shell grid items-center gap-12 pt-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <h1 className="sm:text-6xl">Send a little joy to someone you&apos;ve never met.</h1>
          <p className="mt-5 max-w-[36ch] text-xl">
            Join strangers across India, exchange gifts, and make someone&apos;s day. No awkward introductions. Just good
            surprises.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><Link href="/explore">Explore Exchanges</Link></Button>
            <Button asChild variant="secondary"><Link href="/exchanges/new">Create an Exchange</Link></Button>
          </div>
        </div>
        <Parcel className="-rotate-[1.6deg]">
          <Stamp>A<br />small<br />joy</Stamp>
          <dl className="grid gap-4">
            <LabelLine name="To">A stranger<br />in Shillong</LabelLine>
            <LabelLine name="From"><HiddenName animate /></LabelLine>
            <LabelLine name="Contents">A paperback, a note,<br />filter coffee</LabelLine>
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

      <section className="shell grid gap-12">
        <LandingExchanges />
      </section>

      <section className="shell">
        <h2>What a budget can buy</h2>
        <p className="mt-2 max-w-[62ch] text-mute">Each exchange votes on its own. These are common choices.</p>
        <dl className="mt-6 grid border-t border-line sm:grid-cols-2 sm:gap-x-12">
          {budgets.map(([paise, idea]) => (
            <div key={paise} className="flex items-baseline gap-5 border-b border-line py-4">
              <dt className="wide w-24 shrink-0 text-2xl font-bold text-forest">{formatPaise(paise)}</dt>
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
              Postage can cost as much as a small gift, so we show it from the start. These are India Post&apos;s own
              published prices, not our guess.
            </p>
            <p className="mt-4">
              Once you know where your parcel is going, you&apos;ll see the price for that route. You pay at the post
              office. We never touch the money, and we don&apos;t add a fee.
            </p>
          </div>
          <PriceBreakdown
            estimated
            giftBudget={50000}
            shipping={{ from: speedPost.upTo500g.withinState, to: speedPost.upTo500g.otherStates }}
            priceKind="published_tariff"
            tax={null}
            platformFee={0}
            footnote={
              <>
                Postage for a parcel up to 500 g, within a state or to another, from{" "}
                <a href={speedPost.source} className="underline underline-offset-3">India Post&apos;s Speed Post tariff</a>{" "}
                of {speedPost.effective}. GST is extra.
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
