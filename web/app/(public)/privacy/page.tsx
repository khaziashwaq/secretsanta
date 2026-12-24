import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      sections={[
        ["What we keep", <p key="1">Your email, your profile, and any address you save. An address has a name, a phone number and a location, because a courier needs all three. We keep your password only in a scrambled form that we can&apos;t read back.</p>],
        ["Who sees what", <p key="2">Anyone can see your display name, username, picture, city, state and interests. Only you can see your email, PIN code, gift preferences and addresses. When exchanges open, your assigned Santa will also see your address when they&apos;re ready to send, and an administrator can open it to solve a problem. We record each time.</p>],
        ["Who helps us run this", <p key="3">Our website, server, database and email are run by hosting companies: Vercel, Render, Neon and Resend. They process data for us and may do so outside India. Couriers will receive the details on a parcel&apos;s label once exchanges open.</p>],
        ["On your device", <p key="4">We use one cookie to keep you logged in, and a small note in your browser that a login exists. There&apos;s no advertising or tracking.</p>],
        ["Deleting your account", <p key="5">You can delete your account from the Account page. That erases your email, profile and addresses straight away. We keep an anonymous record that an account existed, and backups expire on their own schedule.</p>],
        ["Contact", <p key="6">Questions or complaints: <a className="underline" href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.</p>],
      ]}
    />
  );
}
