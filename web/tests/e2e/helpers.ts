import { randomInt, randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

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
