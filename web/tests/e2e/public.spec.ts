import { expect, expectSoundPage, test } from "./helpers";

for (const path of ["/", "/city", "/explore", "/boxes", "/boxes/00000000-0000-0000-0000-000000000000", "/privacy", "/terms", "/login", "/register", "/forgot-password", "/verify-email", "/reset-password", "/nowhere"])
  test(`${path} is accessible, fits a 360 px screen, and logs no errors`, async ({ page, isMobile }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectSoundPage(page);
    expect(errors).toEqual([]);
  });

test("the landing page leads to both main actions without waking the API", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => r.url().includes("/api/") && calls.push(r.url()));
  await page.goto("/city");
  await page.waitForLoadState("networkidle");
  expect(calls).toEqual([]);
  await page.getByRole("link", { name: "Create an Exchange" }).click();
  await expect(page).toHaveURL("/login?next=%2Fexchanges%2Fnew");
  await page.goto("/city");
  await page.getByRole("link", { name: "Explore Exchanges", exact: true }).click();
  await expect(page).toHaveURL("/explore");
});
