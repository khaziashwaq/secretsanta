import { stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PASSWORD, PHOTO, admin, expect, expectSoundPage, linkFromEmail, newEmail, newMember, test } from "./helpers";

test.use({ actionTimeout: 10_000 });

const inDays = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now() + days * 86_400_000);

test("an owner sets up a club, a member joins, and the box is posted", async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  const slug = `post-${randomUUID().slice(0, 8)}`;
  const shot = async (name: string, on = page) => {
    if (process.env.SHOTS) await on.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png`, fullPage: true });
  };

  // Signing up from the owners' page leads back to setting up a club.
  await page.goto("/clubs"); // the address this page had first
  await expect(page).toHaveURL(/\/$/);
  await expectSoundPage(page);
  await shot("landing");
  await page.getByRole("link", { name: "Set up your club" }).click();
  const owner = newEmail();
  await page.getByLabel("Display name").fill("Tara");
  await page.getByLabel("Email").fill(owner);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("I'm 18 or older").check();
  await page.getByLabel("I accept the terms").check();
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await linkFromEmail(owner, "Confirm your email"));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await page.getByRole("link", { name: "Continue" }).click();
  await page.getByLabel("Email").fill(owner);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page.getByRole("heading", { name: "Set up your club" })).toBeVisible();
  await page.getByLabel("Club name").fill("The Paper Lantern");
  await expect(page.getByLabel("Link name")).toHaveValue("the-paper-lantern");
  await page.getByLabel("Link name").fill(slug);
  await page.getByLabel("One line about it").fill("Hand-painted mail from towns that never were");
  await page.getByLabel("Price in rupees").fill("399");
  await page.getByLabel("Razorpay link").fill("https://example.com/pay");
  await page.getByText("Plum").click();
  await page.getByRole("button", { name: "Make my page" }).click();
  await expect(page.getByText("Paste a Razorpay link, like")).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("Razorpay link").fill("https://rzp.io/rzp/lantern");
  await page.getByRole("button", { name: "Make my page" }).click();
  await expect(page.getByRole("heading", { name: "Add your first box" })).toBeVisible();

  // A box with a whole-box photo and a close-up.
  await page.getByRole("link", { name: "Add a box" }).click();
  await page.getByLabel("Name of this box").fill("The Town of Paper Boats");
  await page.getByLabel("About it").fill("A river town where the post arrives by boat.");
  await page.getByLabel("What's inside").fill("Illustrated map\nTwo stickers\nA letter from the ferryman");
  await page.getByLabel("Orders close").fill(inDays(12));
  await page.getByLabel("You start posting").fill(inDays(15));
  await page.getByRole("button", { name: "Save and add photos" }).click();
  await page.getByLabel("Photo of the whole box").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Add this photo" }).click();
  await page.getByLabel("Add a close-up").setInputFiles(PHOTO);
  await page.getByLabel("What is it?").fill("Illustrated map");
  await page.getByRole("button", { name: "Add this photo" }).click();
  await expect(page.getByAltText("Illustrated map")).toBeVisible();
  await expectSoundPage(page);
  await shot("box");

  // Someone joins from the public page, with no account.
  const visitor = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { "x-real-ip": `10.9.${Date.now() % 250}.7` } });
  const guest = await visitor.newPage();
  const member = newEmail();
  await guest.goto(`/c/${slug}`);
  await expect(guest.getByRole("heading", { level: 1, name: "The Paper Lantern" })).toBeVisible();
  await expect(guest).toHaveTitle("The Paper Lantern");
  await expect(guest.getByRole("heading", { name: "The Town of Paper Boats" })).toBeVisible();
  await expect.poll(() => guest.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expectSoundPage(guest);
  await shot("club", guest);
  await guest.getByRole("button", { name: "Join and go to payment" }).click();
  await expect(guest.getByText("Tick this so the club can post to you.")).toBeVisible();
  await guest.getByLabel("Email").fill(member);
  await guest.getByLabel("Name for the parcel").fill("Riya Sen");
  await guest.getByLabel("Mobile number").fill("98765 43210");
  await guest.getByLabel("Flat, house or building").fill("14 Ferry Lane");
  await guest.getByLabel("PIN code").fill("700001");
  await guest.getByLabel("City or town").fill("Kolkata");
  await guest.getByLabel("State").selectOption("West Bengal");
  await guest.getByLabel(/can see these details/).check();
  await guest.getByRole("button", { name: "Join and go to payment" }).click();
  await expect(guest.getByRole("link", { name: "Pay on Razorpay" })).toHaveAttribute("href", "https://rzp.io/rzp/lantern");
  await expectSoundPage(guest);

  // Posting day: paid, label, tracking, posted.
  await page.getByRole("link", { name: "Boxes" }).click();
  await expect(page.getByText("1 active member")).toBeVisible();
  await expectSoundPage(page);
  await shot("dashboard");
  await page.getByRole("link", { name: "Posting day" }).click();
  await page.getByRole("button", { name: "Mark as paid for Riya Sen" }).click();
  await page.getByRole("button", { name: "Add tracking for Riya Sen" }).click();
  await page.getByLabel("Tracking number").fill("ED123456789IN");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("ED123456789IN")).toBeVisible();
  await expectSoundPage(page);
  await shot("posting");
  await page.getByRole("link", { name: "Print the label" }).click();
  await expect(page.getByRole("list", { name: "Labels" })).toContainText("14 Ferry Lane");
  await expectSoundPage(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("navigation")).toBeHidden();
  await shot("labels");
  const pagesFor = async (count: number) => {
    await page.getByRole("list", { name: "Labels" }).evaluate((list, want) => {
      while (list.children.length < want) list.append(list.children[0].cloneNode(true));
    }, count);
    return (await page.pdf({ format: "A4", preferCSSPageSize: true })).toString("latin1").match(/\/Type \/Page\b/g)?.length;
  };
  expect(await pagesFor(10)).toBe(1);
  expect(await pagesFor(11)).toBe(2);
  await page.emulateMedia({ media: null });
  await page.getByRole("link", { name: "Back to posting day" }).click();
  await page.getByRole("button", { name: "Mark as posted for Riya Sen" }).click();
  await expect(page.getByRole("button", { name: "Undo for Riya Sen" })).toBeVisible();

  // The member's private page, from the email.
  await guest.goto(await linkFromEmail(member, "The Town of Paper Boats is on its way"));
  await expect(guest.getByText("Kolkata 700001")).toBeVisible();
  await expect(guest.getByText("ED123456789IN")).toBeVisible();
  await expect(guest.getByText("Ferry Lane")).toHaveCount(0);
  await expectSoundPage(guest);
  await shot("member", guest);
  await guest.getByRole("button", { name: "Pause" }).click();
  await expect(guest.getByText("This doesn't stop an automatic payment.")).toBeVisible();
  await linkFromEmail(owner, "Riya Sen has paused");

  // The content kit draws real pictures.
  await page.getByRole("link", { name: "Boxes" }).click();
  await page.getByRole("link", { name: "Posts to share" }).click();
  await expect(page.locator("canvas[data-ready=true]")).toHaveCount(5);
  await expectSoundPage(page);
  await shot("kit");
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save picture" }).first().click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe(`${slug}-${inDays(0)}-post.jpg`);
  expect((await stat(await file.path())).size).toBeGreaterThan(20_000);
  await page.getByText("Story", { exact: true }).click();
  await expect(page.locator("canvas").first()).toHaveJSProperty("height", 1920);
  await shot("kit-story");

  // Members and settings.
  await page.getByRole("link", { name: "Members" }).click();
  await expect(page.getByRole("heading", { name: "Riya Sen" })).toContainText("Paused");
  await expectSoundPage(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("If mail doesn't arrive").fill("I'll send it again, free.");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved. Your page is up to date.")).toBeVisible();
  await expectSoundPage(page);
  await shot("settings");
  await guest.goto(`/c/${slug}`);
  await expect(guest.getByRole("main").getByText("I'll send it again, free.")).toBeVisible();
  await visitor.close();
});

test("a club that outgrows the free plan is asked to upgrade, until it has paid", async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const slug = `plan-${randomUUID().slice(0, 8)}`;
  await newMember(page);
  await page.goto("/club");
  await page.getByLabel("Club name").fill("The Paper Lantern");
  await page.getByLabel("Link name").fill(slug);
  await page.getByLabel("Price in rupees").fill("399");
  await page.getByLabel("Razorpay link").fill("https://rzp.io/rzp/lantern");
  await page.getByRole("button", { name: "Make my page" }).click();
  await expect(page.getByRole("heading", { name: "Add your first box" })).toBeVisible();

  const address = { recipient_name: "Riya Sen", phone: "9876543210", line1: "14 Ferry Lane", city: "Kolkata", state_code: "WB", pin_code: "700001" };
  const join = async () => {
    const response = await request.post(`/api/v1/clubs/${slug}/join`, { data: { ...address, email: newEmail() } });
    expect(response.status(), await response.text()).toBe(201);
  };
  const upgrade = page.getByRole("link", { name: "Upgrade for ₹299 a month" });
  for (let i = 0; i < 10; i++) await join();
  await page.reload();
  await expect(page.getByText("10 active members", { exact: true })).toBeVisible();
  await expect(upgrade).toHaveCount(0);
  await join();
  await page.reload();
  await expect(upgrade).toHaveAttribute("href", "https://rzp.io/rzp/postday");
  await expectSoundPage(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-upgrade.png` });

  admin("set-plan", slug, "paid");
  await page.reload();
  await expect(page.getByText("11 active members", { exact: true })).toBeVisible();
  await expect(upgrade).toHaveCount(0);
});

test("a link nobody owns, and a private page without its key", async ({ page }) => {
  await page.goto("/c/nobody-has-this-one");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/c/nobody-has-this-one/member");
  await expect(page.getByRole("heading", { name: "Get your private link" })).toBeVisible();
  await expectSoundPage(page);
});
