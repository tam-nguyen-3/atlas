import { expect, test } from "vitest";
import {
  completeOnboardingSchema,
  profileSchema,
  updateProfileSchema,
} from "./api.js";

test("profile parsing trims names and permits clearing the cohort", () => {
  expect(
    updateProfileSchema.parse({ displayName: " Ada ", cohort: null }),
  ).toEqual({ displayName: "Ada", cohort: null });
});
test.each([
  {},
  { cohort: "M2027" },
  { cohort: "m27" },
  { cohort: "M٢٧" },
  { displayName: " " },
  { email: "ada@minerva.edu" },
])("rejects invalid profile patch %j", (input) => {
  expect(updateProfileSchema.safeParse(input).success).toBe(false);
});

test("onboarding parsing trims the city slug and permits a null cohort", () => {
  expect(
    completeOnboardingSchema.parse({
      cohort: null,
      currentCitySlug: " tokyo ",
    }),
  ).toEqual({ cohort: null, currentCitySlug: "tokyo" });
});
test.each([
  {},
  { currentCitySlug: "tokyo" },
  { cohort: null, currentCitySlug: " " },
  { cohort: "m27", currentCitySlug: "tokyo" },
  { cohort: null, currentCitySlug: "tokyo", displayName: "Ada" },
  { cohort: null, currentCitySlug: "tokyo", avatarUrl: null },
])("rejects invalid onboarding input %j", (input) => {
  expect(completeOnboardingSchema.safeParse(input).success).toBe(false);
});
test("profile patches can set or clear the rotation city but not blank it", () => {
  expect(updateProfileSchema.parse({ currentCitySlug: null })).toEqual({
    currentCitySlug: null,
  });
  expect(updateProfileSchema.parse({ currentCitySlug: " tokyo " })).toEqual({
    currentCitySlug: "tokyo",
  });
  expect(updateProfileSchema.safeParse({ currentCitySlug: "" }).success).toBe(
    false,
  );
});
test("profiles carry onboarding state and a private rotation city", () => {
  const base = {
    id: "00000000-0000-4000-8000-000000000000",
    email: "ada@minerva.edu",
    displayName: "Ada",
    cohort: null,
    avatarUrl: null,
  };
  expect(
    profileSchema.parse({
      ...base,
      onboarded: true,
      currentCity: { slug: "tokyo", name: "Tokyo", timezone: "Asia/Tokyo" },
    }).currentCity?.slug,
  ).toBe("tokyo");
  expect(profileSchema.safeParse(base).success).toBe(false);
});
