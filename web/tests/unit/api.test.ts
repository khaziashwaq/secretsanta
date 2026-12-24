import { beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refused = () => json(401, { error: { code: "not_signed_in", message: "Log in to continue." } });

async function load() {
  vi.resetModules();
  return import("@/lib/api");
}

beforeEach(() => localStorage.clear());

describe("safeNext", () => {
  it.each([
    ["/profile", "/profile"],
    ["/people/a?b=1#c", "/people/a?b=1#c"],
    [null, "/home"],
    ["https://evil.example", "/home"],
    ["//evil.example", "/home"],
    ["/\\evil.example", "/home"],
    ["/\t/evil.example", "/home"],
    ["javascript:alert(1)", "/home"],
  ])("%s goes to %s", async (next, expected) => {
    const { safeNext } = await load();
    expect(safeNext(next)).toBe(expected);
  });
});

describe("expired access tokens", () => {
  it("are renewed once, however many requests notice at the same time", async () => {
    const { api, logIn } = await load();
    let refreshes = 0;
    vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string> }) => {
      if (url.endsWith("/auth/login")) return json(200, { access_token: "old" });
      if (url.endsWith("/auth/refresh")) {
        refreshes += 1;
        return json(200, { access_token: "new" });
      }
      return init.headers.Authorization === "Bearer new" ? json(200, { ok: true }) : refused();
    });
    await logIn("a@example.com", "password");
    const results = await Promise.all([api("/one"), api("/two"), api("/three")]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshes).toBe(1);
  });
});

describe("refreshSession", () => {
  it("keeps the session when the network fails", async () => {
    const { refreshSession, sessionHint, UnreachableError } = await load();
    sessionHint.set();
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("offline");
    });
    await expect(refreshSession()).rejects.toBeInstanceOf(UnreachableError);
    expect(sessionHint.exists()).toBe(true);
  });

  it("keeps the session when the host answers for a sleeping API", async () => {
    const { refreshSession, sessionHint, UnreachableError } = await load();
    sessionHint.set();
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502, headers: { "content-type": "text/html" } }));
    await expect(refreshSession()).rejects.toBeInstanceOf(UnreachableError);
    expect(sessionHint.exists()).toBe(true);
  });

  it("ends the session when the API refuses it", async () => {
    const { refreshSession, sessionHint } = await load();
    sessionHint.set();
    vi.stubGlobal("fetch", async () => refused());
    expect(await refreshSession()).toBe(false);
    expect(sessionHint.exists()).toBe(false);
  });
});
