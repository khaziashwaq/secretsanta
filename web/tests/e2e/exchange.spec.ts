import type { Page } from "@playwright/test";
import { apiMember, expect, expectSoundPage, linkFromEmail, logIn, newEmail, newMember, passTime, register, test } from "./helpers";

const slugOf = (page: Page) => new URL(page.url()).pathname.split("/").pop()!;

async function publish(page: Page, name: string, { isPrivate = false } = {}) {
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

test("creating an exchange step by step, then editing and cancelling it", async ({ page }) => {
  test.slow();
  await newMember(page);
  await page.getByRole("link", { name: "Create an exchange" }).click();
  await expectSoundPage(page);

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Use at least 3 characters.")).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill("Monsoon readers");
  await page.getByLabel("Description").fill("One rainy-day book each.");
  await page.getByLabel("Theme").selectOption("Books");
  await page.getByRole("group", { name: "Cover" }).locator("label", { hasText: "Books" }).click();
  await expect(page.getByRole("radio", { name: "Books" })).toBeChecked();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Who can join" })).toBeFocused();
  await page.getByText("Certain states").click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Choose at least one state.")).toBeVisible();
  await expectSoundPage(page);
  await page.getByText("Anywhere in India").click();
  await page.getByLabel("Fewest people").fill("40");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("This can't be lower than the fewest.")).toBeVisible();
  await page.getByLabel("Fewest people").fill("3");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Add a budget").fill("50");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Enter whole rupees between ₹100 and ₹10,000.")).toBeVisible();
  await page.getByLabel("Add a budget").fill("₹1,000");
  await page.getByLabel("Add a budget").press("Enter");
  await expect(page.getByRole("button", { name: "Remove ₹1,000" })).toBeVisible();
  await page.getByRole("button", { name: "Remove ₹300" }).click();
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Continue" }).click();

  const joining = await page.getByLabel("Joining closes").inputValue();
  await page.getByLabel("Everyone is matched").fill(joining);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Leave at least a day after voting closes")).toBeVisible();
  await expectSoundPage(page);
  const voting = await page.getByLabel("Voting closes").inputValue();
  const matching = new Date(Date.parse(voting) + 2 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Everyone is matched").fill(matching);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Check and publish" })).toBeVisible();
  await expect(page.getByText("₹500, ₹750 or ₹1,000")).toBeVisible();
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Publish" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Monsoon readers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
  await expect(page.getByText("8:00 pm").first()).toBeVisible();
  await expectSoundPage(page);

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Monsoon book club");
  await page.getByRole("button", { name: "Remove ₹1,000" }).click();
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Monsoon book club" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Vote for/ })).toHaveCount(2);

  await page.getByRole("button", { name: "Cancel exchange" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel exchange" }).click();
  await expect(page.getByText("Cancelled by the person who created it.")).toBeVisible();
  await page.goto("/exchanges/new");
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("");
});

test("strangers find an exchange, join, vote, see the result, and one leaves", async ({ page, browser, playwright, isMobile }) => {
  test.slow();
  await newMember(page);
  const name = `Tea and letters ${newEmail().slice(7, 15)}`;
  const slug = await publish(page, name);

  // A visitor finds it by searching, signs up, confirms in another tab, and lands back on it.
  const context = await browser.newContext({ viewport: isMobile ? { width: 360, height: 740 } : undefined, extraHTTPHeaders: { "x-real-ip": "10.9.8." + (isMobile ? 7 : 6) } });
  const guest = await context.newPage();
  await guest.goto("/explore");
  await guest.getByLabel("Search").fill(name);
  await guest.getByRole("button", { name: "Search" }).click();
  await expect(guest.getByRole("listitem").filter({ hasText: "Vote on" })).toHaveCount(1);
  await expectSoundPage(guest);
  await guest.getByRole("link", { name }).click();
  await expect(guest.getByRole("button", { name: /Vote for/ })).toHaveCount(0);
  await expectSoundPage(guest);
  await guest.getByRole("link", { name: "Sign up to join" }).click();
  await expect(guest).toHaveURL("/register");
  const email = newEmail();
  await register(guest, email);
  const tab = await context.newPage();
  await tab.goto(await linkFromEmail(email, "Confirm your email"));
  await tab.getByRole("button", { name: "Confirm email" }).click();
  await tab.getByRole("link", { name: "Continue" }).click();
  await logIn(tab, email);
  await expect(tab).toHaveURL(`/exchanges/${slug}`);

  await tab.getByLabel("Your spending limit").fill("7");
  await tab.getByRole("button", { name: "Join exchange" }).click();
  await expect(tab.getByText("Enter whole rupees, at least ₹100.")).toBeVisible();
  await tab.getByLabel("Your spending limit").fill("580");
  await tab.getByRole("button", { name: "Join exchange" }).click();
  await expect(tab.getByRole("heading", { name: "You're in" })).toBeVisible();
  await expect(tab.getByText("Above your ₹580 limit", { exact: true })).toBeVisible();
  await expect(tab.getByText("Could go above your ₹580 limit")).toBeVisible();
  await tab.getByRole("button", { name: /₹300/ }).click();
  await expect(tab.getByRole("button", { name: /₹300/ })).toHaveAttribute("aria-pressed", "true");
  await tab.getByRole("button", { name: /₹500/ }).click();
  await expect(tab.getByRole("button", { name: /₹500.*1 vote/ })).toHaveAttribute("aria-pressed", "true");
  await expect(tab.getByRole("button", { name: /₹300.*0 votes/ })).toBeVisible();
  await expectSoundPage(tab);

  // The creator's page notices by itself.
  await expect(page.getByRole("button", { name: /₹500.*1 vote/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /₹750/ }).click();
  await expect(page.getByRole("button", { name: /₹750.*1 vote/ })).toHaveAttribute("aria-pressed", "true");

  const third = await apiMember(playwright, "Third Person");
  await third(`/exchanges/${slug}/join`, {});

  passTime(slug, "voting_deadline");
  await tab.reload();
  await expect(tab.getByText("The vote was tied, so the lower budget won.")).toBeVisible();
  await expect(tab.getByText(/The budget is ₹500\. Matching is on/)).toBeVisible();
  await expect(tab.getByText(/The ₹500 budget could go above your ₹580 limit/)).toBeVisible();
  await expect(tab.getByRole("button", { name: /Vote for/ })).toHaveCount(0);
  await expectSoundPage(tab);

  await tab.goto("/home");
  await expect(tab.getByRole("link", { name })).toBeVisible();
  await expectSoundPage(tab);
  await tab.getByRole("link", { name }).click();
  await tab.getByRole("button", { name: "Leave this exchange" }).click();
  await tab.getByRole("alertdialog").getByRole("button", { name: "Leave" }).click();
  await expect(tab.getByText("You haven't joined one yet.")).toBeVisible();

  passTime(slug, "matching_at");
  await page.reload();
  await expect(page.getByText("Cancelled, because too few people joined.")).toBeVisible();
});

test("a private exchange opens only with its link, which survives signing up", async ({ page, browser }) => {
  test.slow();
  await newMember(page);
  const slug = await publish(page, "Just us cousins", { isPrivate: true });
  const link = await page.getByLabel("Invitation link").inputValue();
  expect(link).toContain(`/exchanges/${slug}#invite=`);

  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.7.${Math.floor(Math.random() * 255)}.5` } });
  const guest = await context.newPage();
  await guest.goto(`/exchanges/${slug}`);
  await expect(guest.getByRole("heading", { name: "We couldn't find that exchange" })).toBeVisible();
  await expect(guest).not.toHaveTitle(/cousins/);
  await expectSoundPage(guest);
  await guest.goto(`/explore?q=cousins`);
  await expect(guest.getByText("Nothing matches.")).toBeVisible();

  await guest.goto(link);
  await expect(guest.getByRole("heading", { level: 1, name: "Just us cousins" })).toBeVisible();
  await guest.getByRole("link", { name: "Sign up to join" }).click();
  await expect(guest).toHaveURL("/register");
  const email = newEmail();
  await register(guest, email);
  await guest.goto(await linkFromEmail(email, "Confirm your email"));
  await guest.getByRole("button", { name: "Confirm email" }).click();
  await guest.getByRole("link", { name: "Continue" }).click();
  await logIn(guest, email);
  await guest.getByRole("button", { name: "Join exchange" }).click();
  await expect(guest.getByRole("heading", { name: "You're in" })).toBeVisible();

  await page.getByRole("button", { name: "Replace the link" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Replace link" }).click();
  await expect(page.getByLabel("Invitation link")).not.toHaveValue(link);
  const late = await (await browser.newContext()).newPage();
  await late.goto(link);
  await expect(late.getByRole("heading", { name: "We couldn't find that exchange" })).toBeVisible();
});
