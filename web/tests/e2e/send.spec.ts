import { apiMember, expect, expectSoundPage, grantAdmin, linkFromEmail, newMember, packBox, passTime, prepare, publish, test, tick } from "./helpers";

test("sending a gift, receiving one, and an administrator helping", async ({ page, playwright, browser }) => {
  test.slow();
  const email = await newMember(page);
  const name = `Tea for strangers ${email.slice(7, 15)}`;
  const slug = await publish(page, name);
  const others = await Promise.all(["Marigold", "Neel"].map(async (person) => {
    const member = await apiMember(playwright, person);
    await member(`/exchanges/${slug}/join`, {});
    await prepare(member, person, slug);
    return member;
  }));
  // This member's own box and address, through the page.
  const packed = page.waitForResponse((r) => r.url().endsWith("/box") && r.ok());
  await packBox(page);
  const boxId = (await (await packed).json()).viewer.box.id;
  await page.goto("/addresses");
  await page.getByRole("button", { name: "Add an address" }).click();
  for (const [label, text] of [["Name for the parcel", "Meher"], ["Mobile number", "9876543210"], ["Flat, house or building", "12 Church Street"], ["PIN code", "560001"], ["City or town", "Bengaluru"]])
    await page.getByLabel(label).fill(text);
  await page.getByLabel("State").selectOption("Karnataka");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Bengaluru, Karnataka 560001")).toBeVisible();
  passTime(slug, "matching_at");
  await tick(playwright);

  // Sending.
  await page.goto(`/exchanges/${slug}`);
  await expect(page.getByText("It's packed and waiting.")).toBeVisible();
  await page.getByLabel("I'll be a backup sender").click();
  await expect(page.getByLabel("I'll be a backup sender")).toBeChecked();
  await page.getByRole("link", { name: "See who it's for" }).click();
  await page.getByRole("button", { name: "Open the label" }).click();
  await expect(page.getByRole("heading", { name: /^Post your box by/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Up to 500 g ₹90/ })).toBeVisible();
  await expect(page.getByText("221 Hidden Lane")).toHaveCount(0);
  await page.getByRole("button", { name: /^Show \w+'s address$/ }).click();
  await expect(page.getByText("221 Hidden Lane")).toBeVisible();
  await page.waitForTimeout(1200);
  await expectSoundPage(page);
  await page.getByLabel("Tracking number").fill("?");
  await page.getByRole("button", { name: "I've sent it" }).click();
  await expect(page.getByText("Use the letters and numbers printed on your receipt.")).toBeVisible();
  await page.getByLabel("Tracking number").fill("ek 123 456 789 in");
  await page.getByRole("button", { name: "I've sent it" }).click();
  await expect(page.getByRole("heading", { name: "Your box is on its way" })).toBeVisible();
  await expect(page.getByText("EK123456789IN")).toBeVisible();
  await expectSoundPage(page);

  // Receiving.
  for (const member of others) await member(`/exchanges/${slug}/my-assignment/sent`, { carrier: "dtdc", tracking_number: "D7654321" });
  await tick(playwright);
  await page.goto(await linkFromEmail(email, "A box is on its way to you"));
  await expect(page.getByText("It's on its way!")).toBeVisible();
  await expect(page.getByText(/D7654321|DTDC/)).toHaveCount(0);
  await page.getByRole("button", { name: "Something's wrong" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Choose what's wrong.")).toBeVisible();
  await page.getByLabel("What's wrong?").selectOption("It hasn't arrived");
  await expect(page.getByText(/Boxes can take until/)).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("What's wrong?").selectOption("It arrived damaged");
  await page.getByLabel("Details").fill("The cup is in two pieces.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("We're looking into the problem")).toBeVisible();
  await page.getByRole("button", { name: "I've got my box" }).click();
  await page.getByLabel("Thank whoever sent it").fill("I love the half that survived.");
  await page.getByRole("button", { name: "It arrived" }).click();
  await expect(page.getByText("It arrived. We've told the person who sent it.")).toBeVisible();
  await expectSoundPage(page);

  // Reporting, and the administrator's page.
  await page.getByRole("list").getByRole("link", { name: "Neel" }).click();
  await page.getByRole("button", { name: "Report this person" }).click();
  await page.getByLabel("What happened?").fill("Asked me for money.");
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("We'll look into it.")).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "This page is for administrators" })).toBeVisible();
  grantAdmin(email);
  await page.reload();
  const report = page.getByRole("listitem").filter({ hasText: "Asked me for money." }).first();
  await expect(report).toBeVisible();
  await expectSoundPage(page);

  // The box is checked, arrives, and then anyone may guess where it came from.
  const check = page.getByRole("listitem").filter({ hasText: "The traffic has its own weather." }).filter({ hasText: name });
  await expect(check.getByRole("img")).toBeVisible();
  await check.getByRole("button", { name: "Approve" }).click();
  await expect(check).toHaveCount(0);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/boxes/${boxId}`);
  await expect(visitor.getByRole("heading", { name: "We couldn't find that box" })).toBeVisible();
  for (const member of others) await member(`/exchanges/${slug}/received`, { thank_you: "" }).catch(() => null);
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1, name: "Where is this box from?" })).toBeVisible();
  await expect(visitor.getByText(/Bengaluru|Meher/)).toHaveCount(0);
  await expect.poll(() => visitor.getByRole("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(900);
  await expectSoundPage(visitor);
  await visitor.getByRole("button", { name: "Karnataka" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Bengaluru, Karnataka" })).toBeVisible();
  await expect(visitor.getByText("You got it. You're the first to guess.")).toBeVisible();
  await expectSoundPage(visitor);
  await visitor.goto("/boxes");
  await expect(visitor.getByRole("heading", { name: "Bengaluru, Karnataka" }).first()).toBeVisible();
  await expectSoundPage(visitor);

  await page.reload();
  await report.getByLabel("What to do").selectOption("Suspend this person");
  await report.getByRole("button", { name: "Confirm" }).click();
  await expect(report.getByText("Say why, in a few words.")).toBeVisible();
  await report.getByLabel("Reason").fill("Asked a member for money");
  await report.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Asked me for money.")).toHaveCount(0);
});
