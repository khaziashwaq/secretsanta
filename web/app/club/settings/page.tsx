import type { Metadata } from "next";
import { ClubSettings } from "@/components/club/club-form";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return <ClubSettings />;
}
