import { apiMember, expect, expectSoundPage, linkFromEmail, newMember, passTime, prepare, publish, test, tick } from "./helpers";

test("getting ready, being matched, opening the parcel, and matches that change", async ({ page, playwright }) => {
  test.slow();
  const email = await newMember(page);
  const slug = await publish(page, "Letters from the hills");
  await expect(page.getByRole("link", { name: "Add three ideas to your wishlist" })).toBeVisible();
  await expectSoundPage(page);

  await page.getByRole("link", { name: "Add three ideas to your wishlist" }).click();
  for (const [i, idea] of ["A good pen", "Darjeeling tea", "A kite"].entries()) await page.getByLabel(`Idea ${i + 1}`, { exact: true }).fill(idea);
  await page.getByRole("button", { name: "Save wishlist" }).click();
  await expect(page.getByText("It's ready for your Santa.")).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Add a delivery address" }).click();
  await page.getByRole("button", { name: "Add an address" }).click();
  await page.getByLabel("Name for the parcel").fill("Meher D'Souza");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Flat, house or building").fill("12 Church Street");
  await page.getByLabel("PIN code").fill("560001");
  await page.getByLabel("City or town").fill("Bengaluru");
  await page.getByLabel("State").selectOption("Karnataka");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Bengaluru, Karnataka 560001")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("You're ready to be matched.")).toBeVisible();
  await expect(page.getByText(/Your own gift will go to Bengaluru, Karnataka 560001/)).toBeVisible();
  await expectSoundPage(page);

  const others = new Map<string, Awaited<ReturnType<typeof apiMember>>>();
  for (const name of ["Marigold", "Neel", "Tashi"]) {
    const member = await apiMember(playwright, name);
    await prepare(member, name);
    await member(`/exchanges/${slug}/join`, {});
    others.set(name, member);
  }

  // Matching, and the email that announces it.
  passTime(slug, "matching_at");
  await tick(playwright);
  const link = await linkFromEmail(email, "Your parcel is ready to open");
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: /Your parcel is ready to open/ })).toBeVisible();
  await expectSoundPage(page);
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1, name: "Your parcel is ready" })).toBeVisible();
  await expect(page.getByText(/Marigold|Neel|Tashi/)).toHaveCount(0);
  await expectSoundPage(page);

  await page.getByRole("button", { name: "Open the parcel" }).click();
  const heading = page.getByRole("heading", { level: 1, name: /You're (Marigold|Neel|Tashi)'s Santa/ });
  await expect(heading).toBeFocused();
  const recipient = /You're (\w+)'s/.exec(await heading.innerText())![1];
  await expect(page.getByRole("heading", { name: `${recipient}'s brass bookmark` })).toBeVisible();
  await expect(page.getByText("Please avoid: Scented candles.")).toBeVisible();
  await expect(page.getByText("Shillong, Meghalaya")).toBeVisible();
  await expect(page.getByText(/Hidden Lane|793001|9876543210/)).toHaveCount(0);
  await page.waitForTimeout(1500);
  await expectSoundPage(page);
  await page.reload();
  await expect(heading).toBeVisible();

  // The recipient withdraws, so this Santa is given someone else.
  await others.get(recipient)!(`/exchanges/${slug}/leave`, { reason: "time" });
  await tick(playwright);
  await linkFromEmail(email, "You're choosing for someone new");
  await page.goto(`/exchanges/${slug}`);
  await expectSoundPage(page);
  await page.getByRole("link", { name: "Go to your parcel" }).click();
  await page.getByRole("button", { name: "Open the parcel" }).click();
  await expect(heading).toBeVisible();
  await expect(page.getByText(recipient)).toHaveCount(0);

  // Withdrawing needs a reason.
  await page.goto(`/exchanges/${slug}`);
  await page.getByRole("button", { name: "I can't send a gift after all" }).click();
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(page.getByText("Choose a reason.")).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("Why?").selectOption("Something else");
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(page).toHaveURL("/home");
  await page.goto(`/exchanges/${slug}/assignment`);
  await expect(page.getByRole("heading", { name: "There's no parcel here" })).toBeVisible();
  await expectSoundPage(page);
});

test("blocking someone, and undoing it", async ({ page, playwright }) => {
  await newMember(page);
  const other = await apiMember(playwright, "Pushy Person");
  const { username } = await other("/users/me", {}, {}, "PATCH");
  await page.goto(`/people/${username}`);
  await page.getByRole("button", { name: "Block this person" }).click();
  await expectSoundPage(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Block" }).click();
  await expect(page.getByText("You've blocked Pushy Person.")).toBeVisible();
  await expectSoundPage(page);
  await page.goto("/account");
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Unblock Pushy Person" }).click();
  await expect(page.getByRole("heading", { name: "People you've blocked" })).toHaveCount(0);
});
