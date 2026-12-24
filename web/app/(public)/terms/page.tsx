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
        ["What you agree to do", <p key="2">If you&apos;re matched, send one gift within the agreed budget and by the deadline. Choose something kind and lawful. Don&apos;t send alcohol, tobacco, medicines, weapons, batteries, cash, anything that spoils, or anything a courier refuses.</p>],
        ["What we can and can't promise", <p key="3">{brand.name} introduces people to each other. We don&apos;t sell, check, carry or insure gifts. Gifts come from other participants, so we can&apos;t guarantee that you&apos;ll receive one, or that you&apos;ll like it.</p>],
        ["Money", <p key="4">You buy the gift yourself. We never collect money for gifts or hold deposits. You also pay the courier yourself, at the counter. Prices we show are the courier&apos;s published ones, and the counter has the final say.</p>],
        ["Respect people's privacy", <p key="5">Use a recipient&apos;s address only to send their gift. Don&apos;t share it, keep it, or contact them in other ways.</p>],
        ["If things go wrong", <p key="6">Tell us from the exchange page if a gift is missing, damaged or unsafe, and we&apos;ll do what we reasonably can, such as asking a volunteer to send another. If you don&apos;t send your gift, you may lose your own replacement. We may cancel exchanges and suspend accounts that put others at risk. You can delete your account at any time.</p>],
      ]}
    />
  );
}
