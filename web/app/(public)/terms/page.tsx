import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      sections={[
        ["Who can take part", <p key="1">You must be 18 or older and live in India. One account per person, please.</p>],
        ["What you agree to do", <p key="2">Pack a real box from your city, within the agreed budget, and post it by the deadline if you&apos;re matched. Keep it kind and lawful. Food must be factory-sealed and in date. Don&apos;t send homemade food, alcohol, tobacco, medicines, weapons, batteries, cash, plants, anything that spoils, or anything a courier refuses.</p>],
        ["What we can and can't promise", <p key="3">{brand.name} introduces people to each other. We don&apos;t sell, open, carry or insure boxes. We only see a photo. Boxes come from other participants, so we can&apos;t guarantee that you&apos;ll receive one, or that you&apos;ll like it.</p>],
        ["Your photos", <p key="photos">Photograph only your own box, with no faces, names, addresses or phone numbers. If you choose to let people guess where it&apos;s from, you allow us to show the photo and clue on this site and in links people share. We check each one first, and we may ask for another photo.</p>],
        ["Money", <p key="4">You buy what goes in your box. We never collect money for boxes or hold deposits. You also pay the courier yourself, at the counter. Prices we show are the courier&apos;s published ones, and the counter has the final say.</p>],
        ["Mail clubs", <p key="clubs">A mail club is run by its owner, not by us. You pay the owner directly, and they alone are responsible for what they send, for posting it, and for refunds and lost mail under the rules on their page. If you run a club, write honest rules, use only photos and artwork you have the right to use, use members&apos; details only to post to them, and don&apos;t sell anything unlawful. We may take a page down if it breaks these terms.</p>],
        ["Respect people's privacy", <p key="5">Use a recipient&apos;s address only to send their box. Don&apos;t share it, keep it, or contact them in other ways.</p>],
        ["If things go wrong", <p key="6">Tell us from the exchange page if a box is missing, damaged or unsafe, and we&apos;ll do what we reasonably can, such as asking a volunteer to send another. If you don&apos;t send your box, your profile says so, you can&apos;t join another exchange until you&apos;ve put it right with us, and you may lose your own replacement. We may cancel exchanges and suspend accounts that put others at risk. You can delete your account at any time.</p>],
      ]}
    />
  );
}
