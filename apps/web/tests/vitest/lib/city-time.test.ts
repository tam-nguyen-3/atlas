import { expect, test } from "vitest";
import { formatCityTime, greetingFor } from "@/lib/city-time";
import {
  onboardingRedirect,
  welcomeDestination,
} from "@/lib/onboarding-validation";

test.each([
  [false, "/browse", "/welcome"],
  [false, "/profile", "/welcome"],
  [false, "/welcome", null],
  [true, "/welcome", "/browse"],
  [true, "/browse", null],
  [true, "/profile", null],
] as const)(
  "onboarded=%s visiting %s redirects to %s",
  (onboarded, pathname, target) => {
    expect(onboardingRedirect(onboarded, pathname)).toBe(target);
  },
);
test("an onboarded student reloading /welcome keeps their original destination", () => {
  const shared =
    "/browse?city=tokyo&insight=21ce2102-80a6-48db-8d30-93f810fb4321";
  expect(onboardingRedirect(true, "/welcome", shared)).toBe(shared);
  expect(onboardingRedirect(true, "/welcome", "https://evil.com")).toBe(
    "/browse",
  );
  expect(onboardingRedirect(false, "/browse", shared)).toBe("/welcome");
});

const tokyoEvening = new Date("2026-11-28T12:14:00Z");

test("formats the city's local time", () => {
  expect(formatCityTime(tokyoEvening, "Asia/Tokyo")).toBe("9:14 PM");
});
test("an unknown time zone has no local time", () => {
  expect(formatCityTime(tokyoEvening, "Not/AZone")).toBeNull();
});
test.each([
  ["2026-11-28T12:14:00Z", "Asia/Tokyo", "Good evening"],
  ["2026-11-28T17:00:00Z", "America/Los_Angeles", "Good morning"],
  ["2026-11-28T21:00:00Z", "America/Los_Angeles", "Good afternoon"],
  ["2026-11-28T12:59:00Z", "America/Los_Angeles", "Good evening"],
  ["2026-11-28T13:00:00Z", "America/Los_Angeles", "Good morning"],
  ["2026-11-29T02:00:00Z", "America/Los_Angeles", "Good evening"],
])("greets %s in %s with %s", (instant, zone, greeting) => {
  expect(greetingFor(new Date(instant), zone)).toBe(greeting);
});
test("the default destination opens Browse on the chosen city", () => {
  expect(welcomeDestination("/browse", "tokyo")).toBe("/browse?city=tokyo");
});
test("a specific return destination, such as a shared insight, is kept", () => {
  const shared =
    "/browse?city=tokyo&insight=21ce2102-80a6-48db-8d30-93f810fb4321";
  expect(welcomeDestination(shared, "buenos-aires")).toBe(shared);
  expect(welcomeDestination("/profile", "tokyo")).toBe("/profile");
});
