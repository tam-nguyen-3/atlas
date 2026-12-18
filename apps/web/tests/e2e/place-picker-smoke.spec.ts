import AxeBuilder from "@axe-core/playwright";
import { insightDetailSchema } from "@atlas/shared";
import { expect, test } from "./fixtures";

for (const width of [320, 1440]) {
  test(`mocked Google Places compose and save at ${width}px`, async ({
    page,
    signIn,
  }, info) => {
    test.skip(
      process.env.VITE_GOOGLE_MAPS_API_KEY !== "atlas-browser-mock",
      "Run with VITE_GOOGLE_MAPS_API_KEY=atlas-browser-mock to exercise the mocked picker.",
    );
    await page.route("https://maps.googleapis.com/**", (route) =>
      route.abort(),
    );
    await page.addInitScript(() => {
      const places = {
        AutocompleteSessionToken: class {},
        AutocompleteSuggestion: {
          fetchAutocompleteSuggestions: () =>
            Promise.resolve({
              suggestions: [
                ["park", "Dolores Park"],
                ["library", "Main Library"],
                ["ferry", "Ferry Building"],
              ].map(([placeId, name]) => ({
                placePrediction: {
                  placeId,
                  mainText: { text: name },
                  secondaryText: { text: "San Francisco" },
                  toPlace: () => ({ fetchFields: () => Promise.resolve({}) }),
                },
              })),
            }),
        },
      };
      Object.defineProperty(window, "google", {
        value: {
          maps: {
            importLibrary: (name: string) =>
              Promise.resolve(name === "places" ? places : {}),
            Settings: { getInstance: () => ({}) },
          },
        },
      });
    });
    await page.setViewportSize({ width, height: 850 });
    await signIn();
    const create = page.getByRole("button", {
      name: "Create insight",
      exact: true,
    });
    await create.click();
    const dialog = page.getByRole("dialog", { name: "Create insight" });
    await dialog.getByRole("button", { name: "Tag places" }).click();
    const search = dialog.getByRole("combobox", { name: "Places" });
    await expect(search).toBeFocused();
    await search.fill("library");
    await dialog.getByRole("option", { name: /Main Library/ }).click();
    await search.press("Escape");
    await expect(
      dialog.getByRole("button", { name: "Tag places" }),
    ).toBeFocused();
    await expect(
      dialog.getByRole("button", { name: "Remove Main Library" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Discard changes" }).click();
    await create.click();
    await expect(
      dialog.getByRole("button", { name: "Remove Main Library" }),
    ).toHaveCount(0);

    await dialog
      .getByLabel("Insight", { exact: true })
      .fill("Try the libraries and parks on a weekday.");
    await dialog.getByRole("button", { name: "Study & Work" }).click();
    await dialog.getByRole("button", { name: "Tag places" }).click();
    await search.press("Enter");
    await search.fill("dolores");
    await dialog.getByRole("option", { name: /Dolores Park/ }).click();
    await search.fill("library");
    await dialog.getByRole("option", { name: /Main Library/ }).click();
    await search.fill("ferry");
    await expect(
      dialog.getByRole("option", { name: /Ferry Building/ }),
    ).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: info.outputPath(`tag-places-${width}.png`) });
    await dialog.getByRole("option", { name: /Ferry Building/ }).click();
    await dialog.getByRole("button", { name: "Hide place search" }).click();
    await dialog.getByRole("button", { name: "Remove Dolores Park" }).click();

    const response = page.waitForResponse(
      (res) =>
        res.url().endsWith("/api/insights") &&
        res.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Create insight" }).click();
    const posted = await response;
    const insight = insightDetailSchema.parse(await posted.json());
    try {
      expect(posted.request().postDataJSON()).toMatchObject({
        places: [{ googlePlaceId: "library" }, { googlePlaceId: "ferry" }],
      });
      expect(insight.places).toEqual([
        { googlePlaceId: "library" },
        { googlePlaceId: "ferry" },
      ]);
    } finally {
      await page.request.delete(`/api/insights/${insight.id}`, {
        headers: { Origin: "http://localhost:5174" },
      });
    }
  });
}
