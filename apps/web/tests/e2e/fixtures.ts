import { test as base, expect, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

export const credentials = {
  email: process.env.TEST_USER_EMAIL!,
  password: process.env.TEST_USER_PASSWORD!,
};
export async function database(command: "reset-limits" | "revoke-sessions") {
  await promisify(execFile)(
    "pnpm",
    [
      "--filter",
      "@atlas/api",
      "exec",
      "tsx",
      "src/test/browser-db.ts",
      command,
    ],
    {
      cwd: fileURLToPath(new URL("../../../../", import.meta.url)),
    },
  );
}
export async function fillSignIn(page: Page, password = credentials.password) {
  await page.getByLabel("University email").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
}
export const test = base.extend<{
  signIn: () => Promise<void>;
  resetLimits: void;
}>({
  resetLimits: [
    async ({ page }, use) => {
      void page;
      await database("reset-limits");
      await use();
    },
    { auto: true },
  ],
  signIn: async ({ page }, use) => {
    await use(async () => {
      await page.goto("/sign-in");
      await fillSignIn(page);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(
        page.getByRole("combobox", { name: "Choose a city" }),
      ).toBeVisible();
    });
  },
});
export { expect };

/** Creates a fresh account through the real form; lands on /welcome. */
export async function signUp(page: Page, name: string, email: string) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("University email").fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-password-123");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("browser-password-123");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByText("Step 1 of 2")).toBeVisible();
}
/** Skips class, chooses a city, and leaves the welcome screen. */
export async function completeOnboarding(
  page: Page,
  city = { name: "Tokyo", country: "Japan" },
) {
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page
    .getByRole("radio", { name: `${city.name} · ${city.country}` })
    .check();
  await page.getByRole("button", { name: "Finish" }).click();
  await page
    .getByRole("button", { name: `Start exploring ${city.name}` })
    .click();
}

export async function openAccountMenu(page: Page) {
  const trigger = page.getByRole("button", { name: /^Account menu for / });
  if (!(await trigger.isVisible()))
    await page.getByRole("button", { name: "Open navigation" }).click();
  await trigger.click();
}
