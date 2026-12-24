import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      sections={[
        ["What we keep", <p key="1">Your email, your profile, your wishlist, any address you save, and the exchanges you create, join and vote in. We also keep the tracking number of gifts you send, and any thank-you notes, reports or problems you write to us about. An address has a name, a phone number and a location, because a courier needs all three. We keep your password only in a scrambled form that we can&apos;t read back.</p>],
        ["Who sees what", <p key="2">Anyone can see your display name, username, picture, city, state and interests. If you join an exchange, the other people in it see that you did. Vote totals are public, but how you voted isn&apos;t. Only you can see your spending limit, email, PIN code, addresses, and the people you&apos;ve blocked. Once people are matched, your assigned Santa sees your wishlist, gift preferences, city and state. They can also open your full address and phone number, to post your gift. We record each time. Once the exchange is over we erase the copy they used. We never show you who your Santa is, though in a very small group you may be able to guess.</p>],
        ["Who helps us run this", <p key="3">Our website, server, database and email are run by hosting companies: Vercel, Render, Neon and Resend. They process data for us and may do so outside India. Your Santa gives the courier the details written on your parcel.</p>],
        ["On your device", <p key="4">We use one cookie to keep you logged in, and a few small notes in your browser: that a login exists, which invitation link you opened, and where to return you after signing up. There&apos;s no advertising or tracking.</p>],
        ["Deleting your account", <p key="5">You can delete your account from the Account page. That erases your email, profile, wishlist and addresses straight away, and takes you out of your exchanges. We keep an anonymous record that an account existed, and backups expire on their own schedule.</p>],
        ["Contact", <p key="6">Questions or complaints: <a className="underline" href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.</p>],
      ]}
    />
  );
}
