/** Talks to the API. The access token lives only in this module's memory. */

const BASE = "/api/v1";
/** Remembers only that a login exists, so signed-out visitors never wake the API. */
const HINT = "signed-in";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** The API could not be reached at all. Says nothing about whether the person is signed in. */
export class UnreachableError extends Error {
  constructor() {
    super("We can't reach City in a Box right now. Check your connection and try again.");
  }
}

let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

export const sessionHint = {
  key: HINT,
  exists: () => typeof localStorage !== "undefined" && localStorage.getItem(HINT) !== null,
  set: () => localStorage.setItem(HINT, "1"),
  clear: () => localStorage.removeItem(HINT),
};

type Request = { method?: string; body?: unknown; headers?: Record<string, string> };

async function send(path: string, init: Request = {}): Promise<Response> {
  const headers: Record<string, string> = { ...init.headers };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new UnreachableError();
  }
  // Our API always answers in JSON. Anything else is the host saying it is asleep or down.
  const isJson = response.headers.get("content-type")?.includes("application/json");
  if (!response.ok && !isJson) throw new UnreachableError();
  return response;
}

async function unwrap<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = await response.json();
  if (response.ok) return body as T;
  const error = body.error ?? {};
  throw new ApiError(response.status, error.code ?? "unknown", error.message ?? "Something went wrong.", error.fields);
}

/** Exchange the refresh cookie for a new access token. Simultaneous callers share one request. */
export function refreshSession(): Promise<boolean> {
  // The lock makes tabs take turns, so each one sends the cookie the last one received.
  const inTurn = async (work: () => Promise<boolean>): Promise<boolean> =>
    navigator.locks ? await navigator.locks.request("session-refresh", work) : await work();
  refreshing ??= inTurn(async () => {
    try {
      const response = await send("/auth/refresh", { method: "POST" });
      if (response.ok) {
        accessToken = (await response.json()).access_token;
        sessionHint.set();
        return true;
      }
      if (response.status === 401) {
        accessToken = null;
        sessionHint.clear();
        return false;
      }
      return await unwrap<never>(response);
    } finally {
      refreshing = null;
    }
  });
  return refreshing;
}

async function sendSignedIn(path: string, init?: Request): Promise<Response> {
  let response = await send(path, init);
  if (response.status === 401 && accessToken) {
    const { error } = await response.clone().json();
    if (error?.code === "not_signed_in") {
      // If the session is over this asks again as a visitor, which public pages still answer.
      await refreshSession();
      response = await send(path, init);
    }
  }
  return response;
}

export async function api<T = void>(path: string, init?: Request): Promise<T> {
  return unwrap<T>(await sendSignedIn(path, init));
}

/** For pictures that need a login. */
export async function apiBlob(path: string): Promise<Blob> {
  const response = await sendSignedIn(path);
  return response.ok ? response.blob() : unwrap<never>(response);
}

export async function logIn(email: string, password: string): Promise<void> {
  const session = await api<{ access_token: string }>("/auth/login", { method: "POST", body: { email, password } });
  accessToken = session.access_token;
  sessionHint.set();
}

export async function logOut(): Promise<void> {
  await api("/auth/logout", { method: "POST" });
  forgetSession();
}

export function forgetSession(): void {
  accessToken = null;
  sessionHint.clear();
}

/** Where to go after logging in. Only paths on this site are allowed. */
export function safeNext(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/home";
  try {
    const url = new URL(next, "https://here.invalid");
    return url.origin === "https://here.invalid" ? url.pathname + url.search + url.hash : "/home";
  } catch {
    return "/home";
  }
}

export const messageOf = (error: unknown): string =>
  error instanceof ApiError || error instanceof UnreachableError ? error.message : "Something went wrong. Please try again.";
