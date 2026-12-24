import { EyeOff, Flag, Lock, UserCheck } from "lucide-react";
import Link from "next/link";
import { HiddenName, LabelLine, Parcel, Stamp } from "@/components/brand/parcel";
import { PriceBreakdown } from "@/components/money/price-breakdown";
import { LaterSamples, OpenSamples } from "@/components/site/sample-exchanges";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { formatPaise } from "@/lib/money";
import { speedPost } from "@/lib/tariff";

const steps = [
  ["Join an exchange", "Pick a theme you like. See the likely cost before you commit."],
  ["Vote on the budget", "Everyone gets one vote. If the result is too much for you, leave before matching."],
  ["Meet your recipient", "You see their wishlist. They don't see you."],
  ["Send your gift", "Compare postage, approve the exact price, and follow the parcel."],
];

const budgets = [
  [30000, "A paperback, or good chocolate and a note"],
  [50000, "A notebook and pen, or a bag of fresh coffee"],
  [75000, "A small plant pot, or a boxed game"],
  [100000, "Something handmade, or a few little things together"],
] as const;

const safety = [
  [Lock, "Your address stays private", "It's encrypted. Your own Santa can open it when they're ready to send, and an administrator can if there's a problem. We record each time."],
  [EyeOff, "Display names only", "Nobody sees your legal name, email or phone number on your profile. Your Santa gets a name and number for the parcel, never your email."],
  [UserCheck, "Adults with confirmed email", "Everyone is 18 or over and confirms their email before joining an exchange."],
  [Flag, "Help if something goes wrong", "Exchanges will open with reporting, blocking and missing-gift help in place, plus volunteers who step in as backup Santas."],
] as const;

const testimonials = [
  ["I opened a book I'd wanted for years, from someone who had only read my wishlist.", "Sample participant, Pune"],
  ["The best part was choosing something for a person I'll never meet.", "Sample participant, Guwahati"],
];

const questions = [
  { question: "How do I know I'll get a gift?", answer: "We can't promise it, because gifts come from real people. We set a sending deadline, follow parcels, and ask volunteer backup Santas to step in when someone doesn't send theirs." },
  { question: "Who pays for what?", answer: "You buy the gift you send, and you pay the postage for it. You never pay us for the gift itself, and there's no deposit." },
  { question: "What if the budget is more than I wanted?", answer: "After voting closes you have at least 24 hours to leave, with no penalty. You can also set a private limit, and we'll warn you before anything goes over it." },
  { question: "What happens if there's a tie?", answer: "The lower budget wins, so fewer people are priced out." },
  { question: "Will my recipient find out who I am?", answer: "We never tell them. A printed courier label can carry a sender's name, so we'll show you what's on yours before you send. You can choose to reveal yourself once the gift arrives." },
  { question: "Can I run one just for people I know?", answer: "Yes. You'll be able to make an exchange private and share an invitation link." },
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
        <div>
          <h2>Exchanges you could join</h2>
          <p className="mt-2 mb-6 max-w-[62ch] text-mute">
            These are samples, to show the kind of thing we have in mind. Real exchanges open soon.
          </p>
          <OpenSamples />
        </div>
        <div>
          <h2 className="mb-6">Planned for later</h2>
          <LaterSamples />
        </div>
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
            <h2>You approve the postage before you pay it</h2>
            <p className="mt-4">
              Before joining, you see an estimate and where it came from. After matching, you see the options for your
              parcel and route. Nothing is booked until you say yes to an exact amount.
            </p>
            <p className="mt-4">
              If a price changes, we ask you again. If it goes over your limit, you can pick a cheaper option or step
              out. The gift is yours to buy, and we never collect gift money.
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

      <section className="shell">
        <h2>What it could feel like</h2>
        <p className="mt-2 text-mute">Sample content. We&apos;ll replace these with real words from real people.</p>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {testimonials.map(([quote, who]) => (
            <figure key={who} className="border-l-4 border-gold pl-5">
              <blockquote className="text-2xl leading-snug font-medium">{quote}</blockquote>
              <figcaption className="mt-3 text-mute">{who}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="questions" className="shell grid gap-6 lg:grid-cols-[1fr_2fr]">
        <h2>Questions people ask</h2>
        <Accordion items={questions} />
      </section>
    </div>
  );
}
