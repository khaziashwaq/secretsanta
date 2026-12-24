import { apiMember, expect, expectSoundPage, grantAdmin, linkFromEmail, newMember, passTime, prepare, publish, test, tick } from "./helpers";

test("sending a gift, receiving one, and an administrator helping", async ({ page, playwright }) => {
  test.slow();
  const email = await newMember(page);
  const slug = await publish(page, "Tea for strangers");
  const others = await Promise.all(["Marigold", "Neel"].map(async (name) => {
    const member = await apiMember(playwright, name);
    await prepare(member, name);
    await member(`/exchanges/${slug}/join`, {});
    return member;
  }));
  // This member's own wishlist and address, through the page's own session.
  await page.goto("/wishlist");
  for (const i of [1, 2, 3]) await page.getByLabel(`Idea ${i}`, { exact: true }).fill(`Surprise ${i}`);
  await page.getByRole("button", { name: "Save wishlist" }).click();
  await expect(page.getByText("It's ready for your Santa.")).toBeVisible();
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
  await expect(page.getByText("Your Santa is choosing it.")).toBeVisible();
  await page.getByLabel("I'll be a backup Santa").click();
  await expect(page.getByLabel("I'll be a backup Santa")).toBeChecked();
  await page.getByRole("link", { name: "Go to your parcel" }).click();
  await page.getByRole("button", { name: "Open the parcel" }).click();
  await expect(page.getByRole("heading", { name: /^Send your gift by/ })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Your gift is on its way" })).toBeVisible();
  await expect(page.getByText("EK123456789IN")).toBeVisible();
  await expectSoundPage(page);

  // Receiving.
  for (const member of others) await member(`/exchanges/${slug}/my-assignment/sent`, { carrier: "dtdc", tracking_number: "D7654321" });
  await tick(playwright);
  await page.goto(await linkFromEmail(email, "A gift is on its way to you"));
  await expect(page.getByText("It's on its way!")).toBeVisible();
  await expect(page.getByText(/D7654321|DTDC/)).toHaveCount(0);
  await page.getByRole("button", { name: "Something's wrong" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Choose what's wrong.")).toBeVisible();
  await page.getByLabel("What's wrong?").selectOption("It hasn't arrived");
  await expect(page.getByText(/Gifts can take until/)).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("What's wrong?").selectOption("It arrived damaged");
  await page.getByLabel("Details").fill("The cup is in two pieces.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("We're looking into the problem")).toBeVisible();
  await page.getByRole("button", { name: "I've got my gift" }).click();
  await page.getByLabel("Thank your Santa").fill("I love the half that survived.");
  await page.getByRole("button", { name: "It arrived" }).click();
  await expect(page.getByText("It arrived. We've told your Santa.")).toBeVisible();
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
  await report.getByLabel("What to do").selectOption("Suspend this person");
  await report.getByRole("button", { name: "Confirm" }).click();
  await expect(report.getByText("Say why, in a few words.")).toBeVisible();
  await report.getByLabel("Reason").fill("Asked a member for money");
  await report.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Asked me for money.")).toHaveCount(0);
});
