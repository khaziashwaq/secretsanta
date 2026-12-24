import type { Metadata } from "next";
import { ProfileEditor } from "@/components/account/profile-editor";

export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return <ProfileEditor />;
}
