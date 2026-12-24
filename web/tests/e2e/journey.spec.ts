import { PASSWORD, expect, expectSoundPage, linkFromEmail, logIn, newEmail, newMember, register, test } from "./helpers";

test("a new person signs up, sets up their account, and later deletes it", async ({ page, context }) => {
  test.slow();
  const email = newEmail();
  // Capitals and stray spaces, as phone keyboards add them.
  await register(page, email, ` ${email.toUpperCase()} `);

  const link = await linkFromEmail(email, "Confirm your email");
  await page.goto(link);
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByRole("heading", { name: "Your email is confirmed" })).toBeVisible();

  await page.getByRole("link", { name: "Continue" }).click();
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Hello, Meher D'Souza" })).toBeVisible();
  await expectSoundPage(page);

  // The session survives a reload, and a second tab opened alongside.
  const second = await context.newPage();
  await Promise.all([page.reload(), second.goto("/home")]);
  await expect(page.getByRole("heading", { name: /Hello/ })).toBeVisible();
  await expect(second.getByRole("heading", { name: /Hello/ })).toBeVisible();

  await page.getByRole("link", { name: "Edit your profile" }).click();
  await page.getByRole("textbox", { name: "Display name" }).fill("मेहर");
  await page.getByLabel("State").selectOption("Meghalaya");
  await page.getByText("Reading", { exact: true }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await expectSoundPage(page);

  await page.goto("/home");
  await page.getByRole("link", { name: "Make a wishlist" }).click();
  await expectSoundPage(page);
  await page.getByLabel("Idea 1", { exact: true }).fill("A Ruskin Bond paperback");
  await page.getByLabel("Idea 3", { exact: true }).fill("Filter coffee");
  await page.getByLabel("Link for idea 3").fill("http://example.com/coffee");
  await page.getByLabel("Details for idea 2").fill("Dotted, A5");
  await page.getByRole("group", { name: "Gifts I'd enjoy" }).getByText("Books", { exact: true }).click();
  await page.getByRole("group", { name: "Gifts I'd rather not get" }).getByText("Books", { exact: true }).click();
  await expect(page.getByText("Books can't be in both lists.")).toBeVisible();
  await page.getByRole("group", { name: "Gifts I'd rather not get" }).getByText("Books", { exact: true }).click();
  await page.getByRole("button", { name: "Save wishlist" }).click();
  await expect(page.getByText("Say what it is.")).toBeVisible();
  await page.getByLabel("Details for idea 2").fill("");
  await page.getByRole("button", { name: "Save wishlist" }).click();
  // The gap has closed, and the message sits beside the idea it is about.
  await expect(page.getByLabel("Idea 2", { exact: true })).toHaveValue("Filter coffee");
  await expect(page.getByLabel("Link for idea 2")).toHaveAttribute("aria-invalid", "true");
  await expectSoundPage(page);
  await page.getByLabel("Link for idea 2").fill("example.com/coffee");
  await page.getByRole("button", { name: "Save wishlist" }).click();
  await expect(page.getByText("Wishlist saved. Add 1 more idea to be matched.")).toBeVisible();
  await page.getByLabel("Idea 3", { exact: true }).fill("A dotted notebook");
  await page.getByRole("button", { name: "Add another idea" }).click();
  await page.getByLabel("Please avoid").fill("Scented candles.");
  await page.getByRole("button", { name: "Save wishlist" }).click();
  await expect(page.getByText("Wishlist saved. It's ready for your Santa.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Link for idea 2")).toHaveValue("https://example.com/coffee");
  await expect(page.getByRole("checkbox", { name: "Books" }).first()).toBeChecked();

  await page.goto("/addresses");
  await page.getByRole("button", { name: "Add an address" }).click();
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Choose a state.")).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("Name for the parcel").fill("Meher D'Souza");
  await page.getByLabel("Mobile number").fill("+91 98765-43210");
  await page.getByLabel("Flat, house or building").fill("12 Laitumkhrah Main Road");
  await page.getByLabel("PIN code").fill("793 003");
  await page.getByLabel("City or town").fill("Shillong");
  await page.getByLabel("State").selectOption("Meghalaya");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Shillong, Meghalaya 793003")).toBeVisible();
  await expect(page.getByText("+91 98765 43210")).toBeVisible();
  await expect(page.getByText("Default", { exact: true })).toBeVisible();
  await expectSoundPage(page);

  await page.getByRole("button", { name: /^Edit/ }).click();
  await page.getByLabel("Landmark").fill("Don Bosco Square");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Near Don Bosco Square")).toBeVisible();

  await page.goto("/home");
  await expect(page.getByText("You're all set.")).toBeVisible();

  // Logging out here logs out the other tab too.
  await page.goto("/account");
  await expectSoundPage(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Send a little joy/ })).toBeVisible();
  await expect(second.getByRole("heading", { name: "Log in" })).toBeVisible();
  await page.goto("/addresses");
  await expect(page).toHaveURL("/login?next=%2Faddresses");
  await logIn(page, email);
  await expect(page.getByText("Near Don Bosco Square")).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Enter your password to confirm").fill("not my password");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("That password isn't right.")).toBeVisible();
  await page.getByLabel("Enter your password to confirm").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
});

test("a forgotten password can be replaced once", async ({ page }) => {
  const email = await newMember(page);
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const link = await linkFromEmail(email, "Choose a new password");

  await page.goto(link);
  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expectSoundPage(page);
  await page.getByLabel("New password").fill("a different long one");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Your password is changed" })).toBeVisible();
  await page.getByRole("button", { name: "Log in" }).click();
  await logIn(page, email, "a different long one");
  await expect(page.getByRole("heading", { name: /Hello/ })).toBeVisible();

  await page.goto("about:blank");
  await page.goto(link);
  await page.getByLabel("New password").fill("one more long one");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "This link has already been used" })).toBeVisible();
});

test("the confirmation link explains itself when opened twice", async ({ page }) => {
  const email = newEmail();
  await register(page, email);
  const link = await linkFromEmail(email, "Confirm your email");
  for (const title of ["Your email is confirmed", "This link has already been used"]) {
    await page.goto("about:blank");
    await page.goto(link);
    await page.getByRole("button", { name: "Confirm email" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
});

test("a sleeping API does not log anyone out", async ({ page }) => {
  await newMember(page);
  await page.route("**/api/**", (route) => route.fulfill({ status: 502, contentType: "text/html", body: "<html>" }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "This didn't load" })).toBeVisible();
  await page.unroute("**/api/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: /Hello/ })).toBeVisible();
});

test("a public profile shows nothing private", async ({ page, browser }) => {
  const email = await newMember(page);
  await page.goto("/profile");
  const username = await page.getByRole("textbox", { name: "Username" }).inputValue();
  const visitor = await (await browser.newContext()).newPage();
  const answer = visitor.waitForResponse((r) => r.url().includes(`/users/${username}`));
  await visitor.goto(`/people/${username}`);
  await expect(visitor.getByRole("heading", { name: "Meher D'Souza" })).toBeVisible();
  expect(await (await answer).text()).not.toContain(email);
  await expectSoundPage(visitor);
});
