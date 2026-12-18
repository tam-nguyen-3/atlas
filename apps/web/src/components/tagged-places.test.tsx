import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TaggedPlaces } from "./tagged-places";

const googleMock = vi.hoisted(() => ({
  fetch: vi.fn<(id: string) => Promise<{ displayName?: string }>>(),
  status: "LOADED",
}));
vi.mock("embla-carousel-react", () => ({ default: () => [null, undefined] }));
vi.mock("@vis.gl/react-google-maps", () => ({
  APIProvider: ({ children }: { children: ReactNode }) => children,
  APILoadingStatus: { FAILED: "FAILED", AUTH_FAILURE: "AUTH_FAILURE" },
  useApiLoadingStatus: () => googleMock.status,
  useMapsLibrary: () => library,
}));
const library = {
  Place: class {
    id: string;
    constructor({ id }: { id: string }) {
      this.id = id;
    }
    async fetchFields() {
      Object.assign(this, await googleMock.fetch(this.id));
    }
  },
};
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  googleMock.fetch.mockReset();
  googleMock.status = "LOADED";
});
function cards(id: string) {
  return (
    <StrictMode>
      <TaggedPlaces places={[{ googlePlaceId: id }]} />
    </StrictMode>
  );
}

test.each([
  ["", "LOADED"],
  ["test", "AUTH_FAILURE"],
  ["test", "FAILED"],
])("no lookup for key '%s' and status %s", (key, status) => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", key);
  googleMock.status = status;
  render(cards("library"));
  expect(screen.getByText("Place unavailable")).toBeVisible();
  expect(screen.queryByRole("link")).toBeNull();
  expect(googleMock.fetch).not.toHaveBeenCalled();
});

test("closing discards late results and reopening starts a fresh lookup", async () => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "test");
  let finish!: () => void;
  googleMock.fetch
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ displayName: "Old name" });
        }),
    )
    .mockResolvedValueOnce({ displayName: "New name" });
  const dialog = render(cards("library"));
  dialog.rerender(cards("library"));
  expect(googleMock.fetch).toHaveBeenCalledTimes(1);
  dialog.unmount();
  render(cards("library"));
  expect(await screen.findByRole("link")).toHaveTextContent("New name");
  await act(async () => {
    finish();
    await Promise.resolve();
  });
  expect(screen.getByRole("link")).toHaveTextContent("New name");
  expect(googleMock.fetch).toHaveBeenCalledTimes(2);
});

test("limits lookups to ten and keeps unnamed places unavailable", async () => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "test");
  googleMock.fetch.mockResolvedValue({});
  render(
    <TaggedPlaces
      places={Array.from({ length: 11 }, (_, index) => ({
        googlePlaceId: String(index),
      }))}
    />,
  );
  expect(await screen.findAllByText("Place unavailable")).toHaveLength(10);
  expect(googleMock.fetch).toHaveBeenCalledTimes(10);
});
