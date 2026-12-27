import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      sections={[
        ["What we keep", <p key="1">Your email, your profile, the things you like, any address you save, and the exchanges you create, join and vote in. We also keep the photo, clue and city of each box you pack, its tracking number, any thank-you notes, reports or problems you write to us about. An address has a name, a phone number and a location, because a courier needs all three. We keep your password only in a scrambled form that we can&apos;t read back.</p>],
        ["Who sees what", <p key="2">Anyone can see your display name, username, picture, city, state and interests, and how many boxes you&apos;ve sent or missed. If you join an exchange, the other people in it see that you did. Vote totals are public, but how you voted isn&apos;t. Only you can see your spending limit, email, PIN code, addresses, and the people you&apos;ve blocked. Once people are matched, the person sending to you sees the things you like, city and state. They can also open your full address and phone number, to post your box. We record each time. Once the exchange is over we erase the copy they used. We never show you who sent your box, though its contents, the postmark or a small group may let you guess.</p>],
        ["Photos of your box", <p key="photos">We remove hidden details, such as where a photo was taken, before we keep it. Only you and our administrators can see it, unless you choose to let people guess where it&apos;s from. Then, once we&apos;ve checked it and the box has arrived, anyone can see the photo and clue, and learns the city after guessing. We never add your name. Private photos are erased when the exchange is over. You can ask us to take a public one down at any time.</p>],
        ["Mail clubs", <p key="clubs">If you join a mail club, we keep your email, name, phone number and address, whether each month is paid and posted, and anything you write about lost mail. Your name, phone number and address are encrypted. The club&apos;s owner can see all of it, because they post to you. Nobody else can, except our administrators when something goes wrong. We erase your address 60 days after you cancel, and the owner can remove you completely if you ask them. You pay the club on Razorpay, so we never see your card or bank details. If you run a club, everything you write on its page is public except your account&apos;s name and email. Deleting your account deletes your club and its members&apos; details.</p>],
        ["Who helps us run this", <p key="3">Our website, server, database and email are run by hosting companies: Vercel, Render, Neon and Resend. They process data for us and may do so outside India. The person sending to you gives the courier the details written on your parcel.</p>],
        ["On your device", <p key="4">We use one cookie to keep you logged in, and a few small notes in your browser: that a login exists, which invitation link you opened, where to return you after signing up, and which boxes you&apos;ve guessed. There&apos;s no advertising or tracking.</p>],
        ["Deleting your account", <p key="5">You can delete your account from the Account page. That erases your email, profile, boxes, photos and addresses straight away, and takes you out of your exchanges. We keep an anonymous record that an account existed, and backups expire on their own schedule.</p>],
        ["Contact", <p key="6">Questions or complaints: <a className="underline" href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.</p>],
      ]}
    />
  );
}
