"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { UnreachableError } from "@/lib/api";
import { forgetReturnPath, rememberReturnPath } from "@/lib/return-path";
import { useSession } from "@/lib/use-session";

export function RequireSession({ children }: { children: React.ReactNode }) {
  const { status, retry } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status === "signed_in") forgetReturnPath(pathname);
    if (status === "signed_out") {
      if (pathname !== "/home") rememberReturnPath(pathname);
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, pathname, router]);

  if (status === "signed_in") return children;
  if (status === "unreachable") return <LoadProblem error={new UnreachableError()} retry={retry} />;
  return <Loading what="your account" />;
}
