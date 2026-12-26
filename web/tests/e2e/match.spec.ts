import { apiMember, expect, expectSoundPage, linkFromEmail, newMember, packBox, passTime, prepare, publish, test, tick } from "./helpers";

test("getting ready, being matched, opening the parcel, and matches that change", async ({ page, playwright }) => {
  test.slow();
  const email = await newMember(page);
  const slug = await publish(page, "Letters from the hills");
  await expect(page.getByRole("link", { name: "Pack your box and add a photo" })).toBeVisible();
  await expectSoundPage(page);

  // Mistakes first, then a photo that isn't one.
  await page.getByRole("button", { name: "Add a photo of your box" }).click();
  await page.getByRole("button", { name: "It's packed" }).click();
  for (const problem of ["Add a photo of your box.", "Enter where your box is from.", "Choose a state.", "Choose one."]) await expect(page.getByText(problem, { exact: true }).last()).toBeVisible();
  await page.getByLabel("Photo of the open box").setInputFiles({ name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await expect(page.getByText("We couldn't read that photo.")).toBeVisible();
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await packBox(page);
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Change your box" }).click();
  await page.getByLabel("A clue").fill("Filter coffee at every corner.");
  await page.getByRole("button", { name: "It's packed" }).click();
  await expect(page.getByText("Filter coffee at every corner.")).toBeVisible();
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
  await expect(page.getByText(/The box coming to you will go to Bengaluru, Karnataka 560001/)).toBeVisible();
  await expectSoundPage(page);

  const others = new Map<string, Awaited<ReturnType<typeof apiMember>>>();
  for (const name of ["Marigold", "Neel", "Tashi"]) {
    const member = await apiMember(playwright, name);
    await member(`/exchanges/${slug}/join`, {});
    await prepare(member, name, slug);
    others.set(name, member);
  }

  // Matching, and the email that announces it.
  passTime(slug, "matching_at");
  await tick(playwright);
  const link = await linkFromEmail(email, "Your box has somewhere to go");
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: /Your box has somewhere to go/ })).toBeVisible();
  await expectSoundPage(page);
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1, name: "Your box has somewhere to go" })).toBeVisible();
  await expect(page.getByText(/Marigold|Neel|Tashi/)).toHaveCount(0);
  await expectSoundPage(page);

  await page.getByRole("button", { name: "Open the label" }).click();
  const heading = page.getByRole("heading", { level: 1, name: /Your box is for (Marigold|Neel|Tashi)/ });
  await expect(heading).toBeFocused();
  const recipient = /is for (\w+)/.exec(await heading.innerText())![1];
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
  await linkFromEmail(email, "Your box is for someone new");
  await page.goto(`/exchanges/${slug}`);
  await expectSoundPage(page);
  await page.getByRole("link", { name: "See who it's for" }).click();
  await page.getByRole("button", { name: "Open the label" }).click();
  await expect(heading).toBeVisible();
  await expect(page.getByText(recipient)).toHaveCount(0);

  // Withdrawing needs a reason.
  await page.goto(`/exchanges/${slug}`);
  await page.getByRole("button", { name: "I can't send my box after all" }).click();
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(page.getByText("Choose a reason.")).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("Why?").selectOption("Something else");
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(page).toHaveURL("/home");
  await page.goto(`/exchanges/${slug}/assignment`);
  await expect(page.getByRole("heading", { name: "There's nobody to send to yet" })).toBeVisible();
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
