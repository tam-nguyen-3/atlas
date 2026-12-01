import "@testing-library/jest-dom/vitest";
import { afterEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { CompleteOnboarding, Profile } from "@atlas/shared";
import { OnboardingFlow } from "./onboarding";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const cities = [
  {
    slug: "san-francisco",
    name: "San Francisco",
    country: "United States",
    timezone: "America/Los_Angeles",
  },
  { slug: "tokyo", name: "Tokyo", country: "Japan", timezone: "Asia/Tokyo" },
];
const profile: Profile = {
  id: "21ce2102-80a6-48db-8d30-93f810fb4321",
  email: "ada@minerva.edu",
  displayName: "Ada",
  cohort: null,
  avatarUrl: null,
  onboarded: true,
  currentCity: { slug: "tokyo", name: "Tokyo", timezone: "Asia/Tokyo" },
};

function setup(
  save = vi.fn<(values: CompleteOnboarding) => Promise<Profile>>(),
) {
  const onExplore = vi.fn();
  const onSignOut = vi.fn();
  render(
    <OnboardingFlow
      displayName="Ada"
      cities={cities}
      save={save}
      onExplore={onExplore}
      onSignOut={onSignOut}
    />,
  );
  return { save, onExplore, onSignOut };
}

test("greets the new student, then skips class and welcomes them to their city", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-28T12:14:00Z") });
  const { save, onExplore } = setup(
    vi
      .fn<(values: CompleteOnboarding) => Promise<Profile>>()
      .mockResolvedValue(profile),
  );
  expect(
    screen.getByRole("heading", { name: /Nice to meet you, Ada/ }),
  ).toHaveFocus();
  expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  expect(
    screen.getByRole("heading", {
      name: "Where are you living this rotation?",
    }),
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("radio", { name: "Tokyo · Japan" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  expect(
    await screen.findByRole("heading", { name: "Welcome to Tokyo, Ada." }),
  ).toBeInTheDocument();
  expect(save).toHaveBeenCalledExactlyOnceWith({
    cohort: null,
    currentCitySlug: "tokyo",
  });
  expect(
    screen.getByText("It’s 9:14 PM in Tokyo — good evening."),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Start exploring Tokyo" }),
  );
  expect(onExplore).toHaveBeenCalledWith("tokyo");
});

test("an invalid class keeps the student on the class step", () => {
  const { save } = setup();
  fireEvent.change(screen.getByLabelText(/^Class/), {
    target: { value: "m27" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  return waitFor(() => {
    expect(
      screen.getByText("Use M followed by two digits, for example M27."),
    ).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Class/)).toHaveFocus();
  });
});

test("finishing without a city moves focus to the city choices", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  await screen.findByText("Choose the city you’re living in.");
  expect(
    screen.getByRole("radio", { name: "San Francisco · United States" }),
  ).toHaveFocus();
  expect(
    screen.getByRole("radiogroup", { name: "Current rotation city" }),
  ).toHaveAttribute("aria-invalid", "true");
});

test("a city is required before finishing", async () => {
  const { save } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  expect(
    await screen.findByText("Choose the city you’re living in."),
  ).toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

test("a failed save keeps the answers, reports the error, and can be retried once at a time", async () => {
  let resolve!: (value: Profile) => void;
  const save = vi
    .fn<(values: CompleteOnboarding) => Promise<Profile>>()
    .mockRejectedValueOnce(new Error("Network down"))
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
  setup(save);
  fireEvent.change(screen.getByLabelText(/^Class/), {
    target: { value: " M27 " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(await screen.findByRole("radio", { name: "Tokyo · Japan" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Tokyo · Japan" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByLabelText(/^Class/)).toHaveValue(" M27 ");
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(save).toHaveBeenLastCalledWith({
    cohort: "M27",
    currentCitySlug: "tokyo",
  });
  resolve({ ...profile, cohort: "M27" });
  expect(
    await screen.findByRole("heading", { name: "Welcome to Tokyo, Ada." }),
  ).toBeInTheDocument();
});

test("students can sign out from onboarding", () => {
  const { onSignOut } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(onSignOut).toHaveBeenCalledOnce();
});
