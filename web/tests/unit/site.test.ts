import { afterEach, describe, expect, it, vi } from "vitest";

const load = async (own: string, vercel: string) => {
  vi.resetModules();
  vi.stubEnv("SITE_URL", own);
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", vercel);
  return (await import("@/config/site")).siteUrl;
};

describe("the public address", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("prefers our own, then Vercel's, so shared links never point at localhost", async () => {
    expect(await load("https://postday.example", "app.vercel.app")).toBe("https://postday.example");
    expect(await load("", "app.vercel.app")).toBe("https://app.vercel.app");
    expect(await load("", "")).toBe("http://localhost:3000");
  });
});
