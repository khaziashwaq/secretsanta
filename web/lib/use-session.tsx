"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { refreshSession, sessionHint } from "./api";

type Status = "loading" | "signed_in" | "signed_out" | "unreachable";
type Session = { status: Status; slow: boolean; retry: () => void; signedIn: () => void };

const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => setSlow(true), 2000);
    const settle = (next: Status) => {
      clearTimeout(timer);
      if (!current) return;
      setSlow(false);
      setStatus(next);
    };
    const check = async (): Promise<Status> => {
      if (!sessionHint.exists()) return "signed_out";
      try {
        return (await refreshSession()) ? "signed_in" : "signed_out";
      } catch {
        return "unreachable";
      }
    };
    void check().then(settle);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [attempt]);

  // Logging out in one tab logs out the others, and clears whatever they were showing.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load clears memory
      if (event.key === sessionHint.key && event.newValue === null) window.location.assign("/login");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);
  const signedIn = useCallback(() => setStatus("signed_in"), []);

  return <Context value={{ status, slow, retry, signedIn }}>{children}</Context>;
}

export function useSession(): Session {
  const session = useContext(Context);
  if (!session) throw new Error("useSession needs SessionProvider");
  return session;
}
