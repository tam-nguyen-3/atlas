import { expect, test } from "./fixtures";

test("signed-out homepage links to both auth screens", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Everything you wish you knew before rotation.",
  );
  await page.getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/sign-up$/);

  await page.goBack();
  await page.getByRole("banner").getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("mobile visitors can change the front city photo with the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("San Francisco");
  const next = page.getByRole("button", { name: "Next city" });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Tokyo");
  await page.getByRole("button", { name: "Previous city" }).click();
  await expect(page.getByRole("status")).toHaveText("San Francisco");
});

test("signed-in homepage preserves the Browse destination and search", async ({
  page,
  signIn,
}) => {
  await signIn();
  await page.goto("/?city=tokyo");
  await expect(page).toHaveURL(/\/browse\?city=tokyo/);
});
