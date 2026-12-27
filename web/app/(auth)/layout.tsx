import { Suspense } from "react";
import { AuthFrame } from "@/components/account/auth-frame";
import { Header } from "@/components/site/header";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Header />}><AuthFrame>{children}</AuthFrame></Suspense>;
}
