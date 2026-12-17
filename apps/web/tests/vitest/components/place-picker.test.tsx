import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useState, type ReactNode } from "react";
import type { DraftPlace } from "@/lib/contribution-validation";
import { PlacePicker } from "@/components/place-picker";

const maps = vi.hoisted(() => ({
  search: vi.fn<
    (request: google.maps.places.AutocompleteRequest) => Promise<{
      suggestions: Array<{ placePrediction: ReturnType<typeof prediction> }>;
    }>
  >(),
  loadStatus: "LOADED",
  fetchFields: vi.fn<() => Promise<void>>(),
}));

vi.mock("@vis.gl/react-google-maps", () => ({
  APIProvider: ({ children }: { children: ReactNode }) => children,
  APILoadingStatus: { FAILED: "FAILED", AUTH_FAILURE: "AUTH_FAILURE" },
  useApiLoadingStatus: () => maps.loadStatus,
  useMapsLibrary: () => library,
}));

const library = {
  AutocompleteSessionToken: class {},
  AutocompleteSuggestion: { fetchAutocompleteSuggestions: maps.search },
};

function prediction(placeId: string, name = placeId) {
  return {
    placeId,
    mainText: { text: name },
    secondaryText: { text: "San Francisco" },
    toPlace: () => ({ fetchFields: maps.fetchFields }),
  };
}

function results(...places: ReturnType<typeof prediction>[]) {
  return {
    suggestions: places.map((placePrediction) => ({ placePrediction })),
  };
}

function Draft({
  initial = [],
  onSubmit = () => {},
}: {
  initial?: DraftPlace[];
  onSubmit?: (places: DraftPlace[]) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value);
      }}
    >
      <PlacePicker value={value} onChange={setValue} disabled={false} />
      <button type="submit">Create insight</button>
    </form>
  );
}

beforeEach(() => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "fake-browser-key");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  maps.loadStatus = "LOADED";
  maps.search.mockReset();
  maps.fetchFields.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.HTMLElement.prototype, "scrollIntoView");
});

test("selects places by keyboard, starts a new session, and keeps tags removable with search closed", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  maps.search.mockResolvedValue(
    results(
      prediction("park", "Dolores Park"),
      prediction("library", "Main Library"),
    ),
  );
  render(<Draft onSubmit={onSubmit} />);

  await user.click(screen.getByRole("button", { name: "Tag places" }));
  const input = screen.getByRole("combobox", { name: "Places" });
  expect(input).toHaveFocus();
  expect(input).toHaveAttribute("aria-expanded", "false");
  await user.keyboard("{Enter}");
  expect(onSubmit).not.toHaveBeenCalled();
  await user.type(input, "dolores");

  const park = await screen.findByRole("option", { name: /Dolores Park/ });
  expect(input).toHaveAttribute("aria-expanded", "true");
  await waitFor(() => expect(park).toHaveAttribute("aria-selected", "true"));
  await user.keyboard("{Enter}");
  expect(onSubmit).not.toHaveBeenCalled();
  expect(maps.fetchFields).toHaveBeenCalledWith({
    fields: ["formattedAddress"],
  });
  const firstToken = maps.search.mock.lastCall?.[0].sessionToken;

  await user.type(input, "library");
  await user.click(await screen.findByRole("option", { name: /Main Library/ }));
  expect(firstToken).toBeDefined();
  expect(maps.search.mock.lastCall?.[0].sessionToken).not.toBe(firstToken);
  expect(maps.fetchFields).toHaveBeenCalledTimes(2);
  await user.keyboard("{Escape}");
  expect(screen.getByRole("button", { name: "Tag places" })).toHaveFocus();
  expect(input).not.toBeInTheDocument();
  expect(screen.getByText("Google Maps")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Remove Dolores Park" }));
  expect(
    screen.getByRole("button", { name: "Remove Main Library" }),
  ).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Create insight" }));
  expect(onSubmit).toHaveBeenCalledWith([
    { googlePlaceId: "library", name: "Main Library" },
  ]);
});

test("excludes already tagged places and reopens search after removal at the limit", async () => {
  const user = userEvent.setup();
  const initial = Array.from({ length: 9 }, (_, index) => ({
    googlePlaceId: `place-${index}`,
    name: `Tagged place ${index}`,
  }));
  maps.search.mockResolvedValue(
    results(
      prediction("place-0", "Tagged place 0"),
      prediction("museum", "Museum"),
    ),
  );
  render(<Draft initial={initial} />);
  await user.click(screen.getByRole("button", { name: "Tag places" }));
  const input = screen.getByRole("combobox", { name: "Places" });

  await user.type(input, "museum");
  await user.click(await screen.findByRole("option", { name: /Museum/ }));
  expect(input).toBeDisabled();
  expect(
    screen.getByText("10 places tagged. Remove one to add another."),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Remove Museum" }));
  expect(input).toBeEnabled();
  await user.type(input, "museum");
  await screen.findByRole("option", { name: /Museum/ });
  expect(
    screen.queryByRole("option", { name: /Tagged place 0/ }),
  ).not.toBeInTheDocument();
});

test("ignores older matches that arrive after the next search", async () => {
  const user = userEvent.setup();
  let resolveEarlier!: (response: ReturnType<typeof results>) => void;
  const earlier = new Promise<ReturnType<typeof results>>((resolve) => {
    resolveEarlier = resolve;
  });
  maps.search
    .mockReturnValueOnce(earlier)
    .mockResolvedValueOnce(results(prediction("japan", "Japan Center")));
  render(<Draft />);
  await user.click(screen.getByRole("button", { name: "Tag places" }));
  const input = screen.getByRole("combobox", { name: "Places" });
  await user.type(input, "old");
  await waitFor(() => expect(maps.search).toHaveBeenCalledTimes(1));
  await user.clear(input);
  await user.type(input, "new");
  await screen.findByRole("option", { name: /Japan Center/ });
  await act(async () => {
    resolveEarlier(results(prediction("old", "Old result")));
    await earlier;
  });
  expect(screen.getByRole("option", { name: /Japan Center/ })).toBeVisible();
  expect(
    screen.queryByRole("option", { name: /Old result/ }),
  ).not.toBeInTheDocument();
});

test.each(["missing key", "load error", "query error"])(
  "posting still works after a %s",
  async (failure) => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    if (failure === "missing key") vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
    if (failure === "load error") maps.loadStatus = "FAILED";
    if (failure === "query error")
      maps.search.mockRejectedValue(new Error("Google unavailable"));
    render(<Draft onSubmit={onSubmit} />);
    await user.click(screen.getByRole("button", { name: "Tag places" }));
    if (failure === "query error") {
      await user.type(screen.getByRole("combobox", { name: "Places" }), "cafe");
      expect(
        await screen.findByText(
          "Couldn’t search for places. Try another search.",
        ),
      ).toBeVisible();
    } else {
      expect(
        screen.getByText(
          "Place search is unavailable. You can still post your insight.",
        ),
      ).toBeVisible();
      expect(maps.search).not.toHaveBeenCalled();
    }
    await user.click(screen.getByRole("button", { name: "Create insight" }));
    expect(onSubmit).toHaveBeenCalledWith([]);
  },
);
