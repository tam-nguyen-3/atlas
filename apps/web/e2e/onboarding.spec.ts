import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, signUp, completeOnboarding } from "./fixtures";

test("new students onboard, are welcomed to their city, and land on its Browse", async ({
  page,
}) => {
  await page.goto("/sign-up");
  await signUp(page, "Ada Welcome", `welcome-${randomUUID()}@minerva.edu`);
  const greeting = page.getByRole("heading", {
    name: "Nice to meet you, Ada Welcome. Which class are you in?",
  });
  await expect(greeting).toBeFocused();
  await expect(page).toHaveTitle("Welcome · Minerva Atlas");
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id),
  ).toEqual([]);

  // Every protected page waits for onboarding, remembering where it was going.
  await page.goto("/profile");
  await expect(greeting).toBeVisible();
  const redirected = new URL(page.url());
  expect(redirected.pathname).toBe("/welcome");
  expect(redirected.searchParams.get("returnTo")).toBe("/profile");
  await page.goto("/welcome");
  await expect(greeting).toBeVisible();

  await page.getByLabel(/^Class/).fill("M27");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(
    page.getByText("Choose the city you’re living in."),
  ).toBeVisible();
  await expect(
    page.getByRole("radio", { name: "San Francisco · United States" }),
  ).toBeFocused();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id),
  ).toEqual([]);
  await page.getByRole("radio", { name: "Tokyo · Japan" }).check();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome to Tokyo, Ada Welcome." }),
  ).toBeFocused();
  await expect(page.getByText(/^It’s .+ in Tokyo — good /)).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id),
  ).toEqual([]);
  await page.getByRole("button", { name: "Start exploring Tokyo" }).click();
  await expect(
    page.getByRole("combobox", { name: "Choose a city" }),
  ).toHaveText(/Tokyo/);
  expect(new URL(page.url()).searchParams.get("city")).toBe("tokyo");

  // Onboarding is finished, so /welcome no longer applies.
  await page.goto("/welcome");
  await expect(
    page.getByRole("combobox", { name: "Choose a city" }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/browse");

  // The rotation city is editable, and Browse falls back to it.
  await page.goto("/profile");
  await expect(page.getByLabel(/^Class/)).toHaveValue("M27");
  await page.getByRole("combobox", { name: "Current rotation city" }).click();
  await page.getByRole("option", { name: "Buenos Aires" }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.goto("/browse");
  await expect(
    page.getByRole("combobox", { name: "Choose a city" }),
  ).toHaveText(/Buenos Aires/);
});

test("reloading the welcome screen still leads to the shared insight", async ({
  page,
}) => {
  const insight = randomUUID();
  await page.goto(`/browse?city=tokyo&insight=${insight}`);
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, "Reload Follower", `reload-${randomUUID()}@minerva.edu`);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.getByRole("radio", { name: "Tokyo · Japan" }).check();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome to Tokyo, Reload Follower." }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Insight not found" }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("insight")).toBe(insight);
});

test("a shared insight link survives sign-up and onboarding", async ({
  page,
}) => {
  const insight = randomUUID();
  await page.goto(`/browse?city=tokyo&insight=${insight}`);
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, "Link Follower", `link-${randomUUID()}@minerva.edu`);
  await completeOnboarding(page, {
    name: "Buenos Aires",
    country: "Argentina",
  });
  await expect(
    page.getByRole("heading", { name: "Insight not found" }),
  ).toBeVisible();
  const url = new URL(page.url());
  expect(url.searchParams.get("insight")).toBe(insight);
  expect(url.searchParams.get("city")).toBe("tokyo");
});
