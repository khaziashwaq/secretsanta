import type { Metadata } from "next";
import { CreateExchange } from "@/components/exchange/create-form";

export const metadata: Metadata = { title: "Create an exchange" };

export default function Page() {
  return <CreateExchange />;
}
