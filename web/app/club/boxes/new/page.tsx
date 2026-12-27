import type { Metadata } from "next";
import { NewBox } from "@/components/club/box-form";

export const metadata: Metadata = { title: "New box" };

export default function Page() {
  return <NewBox />;
}
