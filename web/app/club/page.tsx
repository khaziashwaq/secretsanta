import type { Metadata } from "next";
import { Dashboard } from "@/components/club/dashboard";

export const metadata: Metadata = { title: "Your boxes" };

export default function Page() {
  return <Dashboard />;
}
