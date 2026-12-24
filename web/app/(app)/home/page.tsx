import type { Metadata } from "next";
import { MemberHome } from "@/components/account/member-home";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <MemberHome />;
}
