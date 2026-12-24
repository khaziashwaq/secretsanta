import { NextResponse, type NextRequest } from "next/server";

/**
 * Forwards /api/* to FastAPI, so the browser only ever talks to one site and the
 * refresh cookie is first-party. The API trusts X-Client-IP only alongside the shared secret.
 */
export function proxy(request: NextRequest) {
  const origin = process.env.API_ORIGIN ?? "http://localhost:8000";
  const headers = new Headers(request.headers);
  headers.delete("x-client-ip");
  headers.set("x-proxy-secret", process.env.PROXY_SECRET ?? "development-proxy-secret");
  // Vercel overwrites both headers itself, so visitors cannot forge them there.
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (ip) headers.set("x-client-ip", ip);
  const target = new URL(request.nextUrl.pathname + request.nextUrl.search, origin);
  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = { matcher: "/api/:path*" };
