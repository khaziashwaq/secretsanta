import type { Metadata } from "next";
import { Members } from "@/components/club/members";

export const metadata: Metadata = { title: "Members" };

export default function Page() {
  return <Members />;
}
