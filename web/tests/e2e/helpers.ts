import { execFileSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page, type PlaywrightWorkerArgs } from "@playwright/test";

const MAILBOX = path.join(__dirname, "../../test-results-mail");

/** Each test arrives from its own address, so tests don't use up each other's rate limits. */
export const test = base.extend({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ "x-real-ip": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` });
  },
});
export { expect };

export const PASSWORD = "marigold tea monsoon";
export const newEmail = () => `person-${randomUUID().slice(0, 12)}@example.com`;

/** The link in the newest email to this person with this subject. */
export async function linkFromEmail(to: string, subject: string): Promise<string> {
  let link = "";
  await expect
    .poll(async () => {
      const names = (await readdir(MAILBOX).catch(() => [])).sort().reverse();
      for (const name of names) {
        const mail = JSON.parse(await readFile(path.join(MAILBOX, name), "utf8").catch(() => "{}") || "{}");
        if (mail.to === to && mail.subject === subject) {
          link = /https?:\/\/\S+/.exec(mail.text)![0];
          break;
        }
      }
      return link;
    })
    .not.toBe("");
  return link;
}

export async function register(page: Page, email: string, typedEmail = email) {
  await page.goto("/register");
  await page.getByLabel("Display name").fill("Meher D'Souza");
  await page.getByLabel("Email").fill(typedEmail);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("I'm 18 or older").check();
  await page.getByLabel("I accept the terms").check();
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

export async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function newMember(page: Page): Promise<string> {
  const email = newEmail();
  await register(page, email);
  await page.goto(await linkFromEmail(email, "Confirm your email"));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await page.getByRole("link", { name: "Continue" }).click();
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Hello, Meher D'Souza" })).toBeVisible();
  return email;
}

/** No accessibility violations, and nothing wider than the screen. */
export async function expectSoundPage(page: Page) {
  await page.waitForTimeout(300); // let short fades finish, or axe measures half-faded text
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ; ")}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

export const E2E_DATABASE = process.env.E2E_DATABASE_URL ?? "postgresql://postgres@localhost:5432/secretly_e2e";

/** Makes a deadline of an exchange have just passed. */
export function passTime(slug: string, deadline: "join_deadline" | "voting_deadline" | "matching_at") {
  execFileSync("uv", ["run", "python", path.join(__dirname, "pass_time.py"), E2E_DATABASE, slug, deadline], {
    cwd: path.join(__dirname, "../../../api"),
  });
}

/** A confirmed member who only uses the API, for filling up exchanges quickly. */
export async function apiMember(playwright: PlaywrightWorkerArgs["playwright"], displayName: string) {
  const headers = { "x-real-ip": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` };
  const request = await playwright.request.newContext({ baseURL: "http://localhost:3100", extraHTTPHeaders: headers });
  const email = newEmail();
  const send = async (url: string, data: object, extra: Record<string, string> = {}, method = "POST") => {
    const response = await request.fetch(`/api/v1${url}`, { method, data, headers: extra });
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true);
    return response;
  };
  await send("/auth/register", { email, password: PASSWORD, display_name: displayName, is_adult: true, terms_version: "2026-12" });
  const token = new URLSearchParams(new URL(await linkFromEmail(email, "Confirm your email")).hash.slice(1)).get("token");
  await send("/auth/verify-email", { token });
  const { access_token } = await (await send("/auth/login", { email, password: PASSWORD })).json();
  return (url: string, data: object, extra: Record<string, string> = {}, method = "POST") =>
    send(url, data, { Authorization: `Bearer ${access_token}`, ...extra }, method).then(async (r) => (r.status() === 204 ? null : r.json()));
}
export type ApiMember = Awaited<ReturnType<typeof apiMember>>;

/** A picture of a box: a brown square that any browser can read. */
export const PHOTO = path.join(__dirname, "box.jpg");

/** Give an API member, who has joined, everything they need to be matched. */
export async function prepare(member: ApiMember, name: string, slug: string, { isPublic = true } = {}) {
  const photo = (await readFile(PHOTO)).toString("base64");
  await member(`/exchanges/${slug}/box`, { photo, city: "Shillong", state_code: "ML", clue: `${name} hears rain most days.`, is_public: isPublic }, {}, "PUT");
  const items = ["paperback", "tea sampler", "brass bookmark"].map((thing) => ({ title: `${name}'s ${thing}`, url: "https://www.example.com/x" }));
  await member("/users/me/wishlist", { items, avoid: "Scented candles.", note: "Surprise me!" }, {}, "PUT");
  await member("/users/me/addresses", {
    recipient_name: `${name} Private`, phone: "9876543210", line1: "221 Hidden Lane", city: "Shillong", state_code: "ML", pin_code: "793001",
  });
}

/** Run the scheduler, as the timed job does in production. */
export async function tick(playwright: PlaywrightWorkerArgs["playwright"]) {
  const request = await playwright.request.newContext();
  const response = await request.post("http://localhost:8100/api/v1/internal/tick", { headers: { "X-Tick-Secret": "development-tick-secret" } });
  expect(response.ok()).toBe(true);
}

/** Pack a box through the page, as a member would. */
export async function packBox(page: Page, { city = "Bengaluru", state = "Karnataka" } = {}) {
  await page.getByRole("button", { name: "Add a photo of your box" }).click();
  await page.getByLabel("Photo of the open box").setInputFiles(PHOTO);
  await expect(page.getByAltText("The photo you chose")).toBeVisible();
  await page.getByLabel("City or town").fill(city);
  await page.getByLabel("State").selectOption(state);
  await page.getByLabel("A clue").fill("The traffic has its own weather.");
  await page.getByText("Yes, once it has arrived").click();
  await page.getByRole("button", { name: "It's packed" }).click();
  await expect(page.getByAltText("The box you packed")).toBeVisible();
}

const slugOf = (page: Page) => new URL(page.url()).pathname.split("/").pop()!;

export async function publish(page: Page, name: string, { isPrivate = false } = {}) {
  await page.goto("/exchanges/new");
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  if (isPrivate) await page.getByText("Only people with the link").click();
  await page.getByLabel("Fewest people").fill("3");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return slugOf(page);
}

/** Run an administrator's command, as in production. */
export function admin(...command: string[]) {
  execFileSync("uv", ["run", "python", "-m", "app.admin", ...command], {
    cwd: path.join(__dirname, "../../../api"),
    env: { ...process.env, DATABASE_URL: E2E_DATABASE },
  });
}

export const grantAdmin = (email: string) => admin("grant", email);
