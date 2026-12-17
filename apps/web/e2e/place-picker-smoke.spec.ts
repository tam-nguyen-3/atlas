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
      const calls: string[] = [];
      Object.assign(window, { placeCalls: calls });
      const places = {
        Place: class {
          id: string;
          constructor({ id }: { id: string }) {
            this.id = id;
          }
          async fetchFields() {
            calls.push(this.id);
            if (this.id === "missing") throw new Error("Missing place");
            if (this.id === "slow")
              await new Promise((resolve) =>
                window.addEventListener("resolve-place", resolve, {
                  once: true,
                }),
              );
            Object.assign(this, {
              displayName:
                this.id === "library"
                  ? "Main Library"
                  : this.id === "ferry"
                    ? "Ferry Building"
                    : "A long place name that must wrap within the card " +
                      this.id,
              shortFormattedAddress: "1 Market St",
              addressComponents:
                this.id === "library"
                  ? [{ types: ["neighborhood"], longText: "Civic Center" }]
                  : [],
            });
          }
        },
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
      const url = "/browse?city=general&insight=" + insight.id;
      await page.goto(url);
      const cards = page.getByRole("region", { name: "Tagged places" });
      const library = cards.getByRole("link", { name: /Main Library/ });
      const previous = cards.getByRole("button", { name: "Previous place" });
      const next = cards.getByRole("button", { name: "Next place" });
      const ferry = cards.getByRole("link", { name: /Ferry Building/ });
      await expect(library).toContainText("Civic Center");
      await expect(library).toHaveAttribute(
        "href",
        /query=Main\+Library&query_place_id=library/,
      );
      await expect(cards.getByText("1 Market St")).toHaveCount(1);
      await expect(previous).toBeHidden();
      if (width === 320) {
        await expect(next).toBeEnabled();
        await expect(next).toHaveCSS("width", "44px");
        await expect(next).toHaveCSS("height", "44px");
        await expect(next).toHaveCSS("border-radius", "50%");
        await expect(next).toBeInViewport({ ratio: 1 });
      } else {
        await expect(next).toBeHidden();
      }
      await expect(library.getByText("Main Library")).toHaveCSS(
        "font-size",
        "14px",
      );
      await expect(library.getByText("Civic Center")).toHaveCSS(
        "font-size",
        "13px",
      );
      await expect(ferry).toBeInViewport({
        ratio: width === 320 ? 0.01 : 0.98,
      });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.screenshot({
        path: info.outputPath("cards-" + width + ".png"),
      });
      if (width === 320) {
        // The overlay leaves the Maps icon reachable at the narrowest width.
        await library.locator("svg").last().click({ trial: true });
        await next.focus();
        await page.keyboard.press("Enter");
        await expect(ferry).toBeInViewport({ ratio: 0.98 });
        await expect(next).toBeFocused();
        await expect(next).toBeDisabled();
        await expect(previous).toBeInViewport({ ratio: 1 });
        await previous.click();
        await expect(library).toBeInViewport({ ratio: 0.98 });
        await expect(previous).toBeDisabled();
        await next.focus();
        await expect(previous).toBeHidden();
        await next.press("Tab");
        await expect(library).toBeFocused();

        await page.setViewportSize({ width: 390, height: 850 });
        const track = cards.locator('[data-slot="carousel-content"]');
        const bounds = (await track.boundingBox())!;
        const swipe = await page.context().newCDPSession(page);
        const y = Math.round(bounds.y + bounds.height / 2);
        const x = Math.round(bounds.x + bounds.width * 0.75);
        await swipe.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        for (let distance = 30; distance <= 180; distance += 30)
          await swipe.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: x - distance, y }],
          });
        await swipe.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await swipe.detach();
        await expect(previous).toBeEnabled();
        await expect(next).toBeHidden();
        await expect(ferry).toBeInViewport({ ratio: 0.98 });
        await previous.click();
        await expect(library).toBeInViewport({ ratio: 0.98 });
        await page.setViewportSize({ width, height: 850 });
      }
      const calls = () =>
        page.evaluate(() => Reflect.get(window, "placeCalls") as string[]);
      for (const count of [0, 1, 3, 10]) {
        const ids = [
          "library",
          "slow",
          "missing",
          "4",
          "5",
          "6",
          "7",
          "8",
          "9",
          "10",
        ].slice(0, count);
        await page.route("**/api/insights/" + insight.id, (route) =>
          route.fulfill({
            json: {
              ...insight,
              places: ids.map((googlePlaceId) => ({ googlePlaceId })),
            },
          }),
        );
        await page.reload();
        await expect(
          page.getByRole("dialog").getByText(insight.body),
        ).toBeVisible();
        await expect.poll(calls).toEqual(ids);
        await page.unroute("**/api/insights/" + insight.id);
        if (!count) {
          await expect(cards).toHaveCount(0);
          continue;
        }
        await expect(library).toBeVisible();
        if (count === 1) {
          await expect(previous).toHaveCount(0);
          await expect(next).toHaveCount(0);
          await expect(library).toBeInViewport({ ratio: 0.98 });
          continue;
        }
        await expect(cards.getByText("Place unavailable")).toHaveCount(1);
        await expect(cards.getByLabel("Loading place")).toHaveCount(1);
        await page.evaluate(() =>
          window.dispatchEvent(new Event("resolve-place")),
        );
        await expect(cards.getByLabel("Loading place")).toHaveCount(0);
        await library.focus();
        if (width === 320) {
          await page.keyboard.press("ArrowRight");
          await expect(previous).toBeEnabled();
          await expect(next).toBeEnabled();
        } else {
          await expect(previous).toBeHidden();
          await expect(next).toBeHidden();
        }
        const remaining = count - 2;
        for (let i = 0; i < remaining; i++)
          await page.keyboard.press("ArrowRight");
        await expect(cards.getByRole("group").last()).toBeInViewport({
          ratio: 0.98,
        });
        expect(await calls()).toEqual(ids);
      }
    } finally {
      await page.request.delete(`/api/insights/${insight.id}`, {
        headers: { Origin: "http://localhost:5174" },
      });
    }
  });
}
