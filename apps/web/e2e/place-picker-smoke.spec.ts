import AxeBuilder from "@axe-core/playwright";
import { insightDetailSchema, type CreateInsight } from "@atlas/shared";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  test.skip(
    process.env.VITE_GOOGLE_MAPS_API_KEY !== "atlas-browser-mock",
    "Run with VITE_GOOGLE_MAPS_API_KEY=atlas-browser-mock to exercise the mocked picker.",
  );
  await page.route("https://maps.googleapis.com/**", (route) => route.abort());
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
});

async function swipeLeft(page: Page, carousel: Locator) {
  const track = carousel.locator('[data-slot="carousel-content"]');
  const bounds = (await track.boundingBox())!;
  const swipe = await page.context().newCDPSession(page);
  try {
    const y = Math.round(bounds.y + bounds.height / 2);
    const x = Math.round(bounds.x + bounds.width * 0.75);
    await swipe.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    const step = Math.round(bounds.width / 9);
    for (let move = 1; move <= 6; move++)
      await swipe.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x - step * move, y }],
      });
    await swipe.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await swipe.detach();
  }
}

async function expectDesktopEdge(
  arrow: Locator,
  adjacentCard: Locator,
  direction: "previous" | "next",
) {
  await expect(arrow).toHaveCSS("width", "30px");
  await expect(arrow).toHaveCSS("height", "30px");
  await expect(adjacentCard).toBeInViewport({ ratio: 0.98 });
  await expect
    .poll(async () => {
      const button = await arrow.boundingBox();
      const card = await adjacentCard.boundingBox();
      if (!button || !card) return null;
      const gap =
        direction === "next"
          ? button.x - (card.x + card.width)
          : card.x - (button.x + button.width);
      return {
        gap: Math.round(gap),
        centered:
          Math.abs(button.y + button.height / 2 - (card.y + card.height / 2)) <=
          2,
      };
    })
    .toEqual({ gap: 3, centered: true });
}

async function expectMutedArrow(arrow: Locator) {
  await expect(arrow).toBeVisible();
  await expect(arrow).toBeDisabled();
  await expect(arrow).toHaveAttribute("tabindex", "-1");
  const mutedColor = await arrow.evaluate((button) => {
    const sample = document.createElement("span").style;
    sample.color = getComputedStyle(button).getPropertyValue("--muted").trim();
    return sample.color;
  });
  await expect(arrow).toHaveCSS("color", mutedColor);
  await expect(arrow).toHaveCSS("cursor", "default");
}

async function expectSinglePlaceControls(carousel: Locator, width: number) {
  const previous = carousel.getByRole("button", { name: "Previous place" });
  const next = carousel.getByRole("button", { name: "Next place" });
  if (width === 320) {
    await expect(previous).toBeHidden();
    await expect(next).toBeHidden();
  } else {
    await expectMutedArrow(previous);
    await expectMutedArrow(next);
    const card = carousel.locator(".place-card");
    await expectDesktopEdge(previous, card, "previous");
    await expectDesktopEdge(next, card, "next");
  }
}

async function expectCompactPlace(link: Locator) {
  await expect(link).toBeInViewport({ ratio: 0.98 });
  await expect(link).toHaveCSS("height", "44px");
  await expect(link.locator(".place-pin")).toHaveCSS("width", "28px");
  const name = link.locator(".place-card-copy > strong");
  const area = link.locator(".place-card-copy > .muted");
  await expect(name).toHaveCSS("white-space", "nowrap");
  await expect(area).toHaveCSS("white-space", "nowrap");
  await expect(name).toHaveCSS("text-overflow", "ellipsis");
  await expect(area).toHaveCSS("text-overflow", "ellipsis");
  await expect(link.locator(".place-card-divider")).toBeVisible();
  await expect
    .poll(async () => {
      const title = await name.boundingBox();
      const district = await area.boundingBox();
      if (!title || !district) return false;
      return (
        district.x >= title.x + title.width &&
        Math.abs(district.y + district.height - (title.y + title.height)) <= 3
      );
    })
    .toBe(true);
  await link.locator("svg").last().click({ trial: true });
}

for (const width of [320, 1440]) {
  test(`mocked Google Places compose and save at ${width}px`, async ({
    page,
    signIn,
  }, info) => {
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

      const city = insight.cities[0]?.slug ?? "general";
      await page.goto(`/browse?city=${city}&q=libraries`);
      const feedCards = page
        .getByRole("article")
        .filter({ hasText: insight.body })
        .getByRole("region", { name: "Tagged places" });
      const feedLibrary = feedCards.getByRole("link", { name: /Main Library/ });
      const feedFerry = feedCards.getByRole("link", { name: /Ferry Building/ });
      const feedNext = feedCards.getByRole("button", { name: "Next place" });
      const feedPrevious = feedCards.getByRole("button", {
        name: "Previous place",
      });
      await feedCards.scrollIntoViewIfNeeded();
      await expect(feedLibrary).toBeInViewport({ ratio: 0.98 });
      if (width === 320) {
        await expect(feedPrevious).toBeHidden();
        await expect(feedNext).toBeInViewport({ ratio: 1 });
        await feedNext.click();
        await expect(feedFerry).toBeInViewport({ ratio: 0.98 });
        await feedPrevious.click();
        await expect(feedLibrary).toBeInViewport({ ratio: 0.98 });
      } else {
        await expect(feedFerry).toBeInViewport({ ratio: 0.98 });
        await expectMutedArrow(feedPrevious);
        await expectMutedArrow(feedNext);
        await expectDesktopEdge(feedPrevious, feedLibrary, "previous");
        await expectDesktopEdge(feedNext, feedFerry, "next");
        await page.setViewportSize({ width: 767, height: 850 });
        await expect(feedPrevious).toBeHidden();
        await expect(feedNext).toBeEnabled();
        await page.setViewportSize({ width: 768, height: 850 });
        await expectMutedArrow(feedNext);
        await expectMutedArrow(feedPrevious);
        await expect(feedCards.locator(".place-carousel-track")).toHaveCSS(
          "padding-right",
          "33px",
        );
        await page.setViewportSize({ width, height: 850 });
      }

      const url = "/browse?city=general&insight=" + insight.id;
      await page.goto(url);
      const cards = page
        .getByRole("dialog")
        .getByRole("region", { name: "Tagged places" });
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
      if (width === 320) {
        await expect(previous).toBeHidden();
        await expect(next).toBeEnabled();
        await expect(next).toHaveCSS("width", "44px");
        await expect(next).toHaveCSS("height", "44px");
        await expect(next).toHaveCSS("border-radius", "50%");
        await expect(next).toBeInViewport({ ratio: 1 });
      } else {
        await expectMutedArrow(previous);
        await expectMutedArrow(next);
        await expectDesktopEdge(previous, library, "previous");
        await expectDesktopEdge(next, ferry, "next");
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
        await swipeLeft(page, cards);
        await expect(previous).toBeEnabled();
        await expect(next).toBeHidden();
        await expect(ferry).toBeInViewport({ ratio: 0.98 });
        await previous.click();
        await expect(library).toBeInViewport({ ratio: 0.98 });
        await page.setViewportSize({ width, height: 850 });
      }
      const calls = () =>
        page.evaluate(() => Reflect.get(window, "placeCalls") as string[]);
      const tenPlaces = [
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
      ];
      for (const ids of [
        [],
        ["library"],
        ["slow"],
        ["missing"],
        tenPlaces.slice(0, 3),
        tenPlaces,
      ]) {
        const count = ids.length;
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
        if (count === 1) {
          if (ids[0] === "slow") {
            await expect(cards.getByLabel("Loading place")).toHaveCSS(
              "height",
              "44px",
            );
            await page.evaluate(() =>
              window.dispatchEvent(new Event("resolve-place")),
            );
          }
          if (ids[0] === "missing") {
            await expect(cards.getByText("Place unavailable")).toHaveCSS(
              "height",
              "44px",
            );
          } else {
            await expectCompactPlace(cards.getByRole("link"));
          }
          await expectSinglePlaceControls(cards, width);
          if (ids[0] === "library") {
            await page.screenshot({
              path: info.outputPath(`single-place-dialog-${width}.png`),
            });
            if (width === 1440) {
              await page.setViewportSize({ width: 320, height: 850 });
              await expectSinglePlaceControls(cards, 320);
              await expectCompactPlace(library);
              await page.setViewportSize({ width, height: 850 });
              await expectSinglePlaceControls(cards, width);
            }
          }
          continue;
        }
        await expect(library).toBeVisible();
        await expect(cards.getByText("Place unavailable")).toHaveCount(1);
        await expect(cards.getByLabel("Loading place")).toHaveCount(1);
        if (width === 320) await expect(previous).toBeHidden();
        else await expectMutedArrow(previous);
        await expect(next).toBeEnabled();
        await page.evaluate(() =>
          window.dispatchEvent(new Event("resolve-place")),
        );
        await expect(cards.getByLabel("Loading place")).toHaveCount(0);
        const lastCard = cards
          .getByRole("group", { name: `${count} of ${count}` })
          .locator(".place-card");
        if (width === 320) {
          await library.focus();
          for (let i = 0; i < count - 1; i++)
            await page.keyboard.press("ArrowRight");
          await expect(lastCard).toBeInViewport({ ratio: 0.98 });
        } else {
          const secondCard = cards
            .getByRole("group", { name: `2 of ${count}` })
            .getByRole("link");
          await expectDesktopEdge(next, secondCard, "next");
          await secondCard.locator("svg").last().click({ trial: true });
          if (count === 3)
            await page.screenshot({
              path: info.outputPath("cards-3-1440.png"),
            });
          for (let i = 0; i < count - 2; i++) await next.click();
          await expect(lastCard).toBeInViewport({ ratio: 0.98 });
          await expect(next).toBeFocused();
          await expectMutedArrow(next);
          await expectDesktopEdge(
            previous,
            cards
              .getByRole("group", { name: `${count - 1} of ${count}` })
              .getByRole("link"),
            "previous",
          );
          if (count === 3)
            await expect(
              cards.getByRole("group", { name: "2 of 3" }).getByRole("link"),
            ).toBeInViewport({ ratio: 0.98 });
          for (let i = 0; i < count - 2; i++) await previous.click();
          await expect(library).toBeInViewport({ ratio: 0.98 });
          await expectMutedArrow(previous);
          await expect(next).toBeEnabled();
        }
        expect(await calls()).toEqual(ids);
      }
    } finally {
      await page.request.delete(`/api/insights/${insight.id}`, {
        headers: { Origin: "http://localhost:5174" },
      });
    }
  });
}

for (const width of [320, 1440]) {
  test(`feed place details follow the visible rows and slides at ${width}px`, async ({
    page,
    signIn,
  }, info) => {
    await page.setViewportSize({ width, height: 850 });
    await signIn();
    const headers = { Origin: "http://localhost:5174" };
    const created: string[] = [];
    async function create(fields: Partial<CreateInsight>) {
      const response = await page.request.post("/api/insights", {
        headers,
        data: {
          body: "Advice",
          categorySlugs: ["food"],
          citySlugs: [],
          ...fields,
        },
      });
      expect(response.status()).toBe(201);
      const insight = insightDetailSchema.parse(await response.json());
      created.push(insight.id);
      return insight.id;
    }
    const firstTitle = "Feedplacecheck near the top";
    const spacerTitle = "Feedplacecheck without places";
    const lastTitle = "Feedplacecheck farther down";
    const browseUrl = "/browse?city=general&q=feedplacecheck&sort=newest";
    const row = (title: string) => page.getByRole("article", { name: title });
    const cards = (title: string) =>
      row(title).getByRole("region", { name: "Tagged places" });
    const calls = () =>
      page.evaluate(() => Reflect.get(window, "placeCalls") as string[]);
    const ids = ["library", "ferry", "missing"];
    const initiallyVisible = ids.slice(0, width === 320 ? 1 : 2);
    try {
      const lastId = await create({
        title: lastTitle,
        places: [{ googlePlaceId: "later" }],
      });
      await create({
        title: spacerTitle,
        body: "Spacing for the feed.\n" + "line\n".repeat(45),
      });
      await create({
        title: firstTitle,
        places: ids.map((googlePlaceId) => ({ googlePlaceId })),
      });

      await page.goto(browseUrl);
      const first = cards(firstTitle);
      const later = cards(lastTitle);
      const library = first.getByRole("link", { name: /Main Library/ });
      const next = first.getByRole("button", { name: "Next place" });
      const previous = first.getByRole("button", { name: "Previous place" });
      await first.scrollIntoViewIfNeeded();
      await expect(library).toBeInViewport({ ratio: 0.9 });
      await expect.poll(calls).toEqual(initiallyVisible);
      await expect(later).not.toBeInViewport();
      await expect(cards(spacerTitle)).toHaveCount(0);
      await expect(library).toHaveAttribute("target", "_blank");
      await library.click({ trial: true });
      await expect(next).toBeEnabled();
      if (width === 1440) {
        await expectMutedArrow(previous);
        const ferry = first.getByRole("link", { name: /Ferry Building/ });
        await expectDesktopEdge(next, ferry, "next");
        await ferry.locator("svg").last().click({ trial: true });
      } else await expect(previous).toBeHidden();
      await page.screenshot({
        path: info.outputPath(`feed-places-${width}.png`),
      });

      if (width === 320) {
        await swipeLeft(page, first);
        await expect(
          first.getByRole("link", { name: /Ferry Building/ }),
        ).toBeInViewport({ ratio: 0.9 });
        await expect.poll(calls).toEqual(ids.slice(0, 2));
        await next.press("Enter");
      } else {
        await next.click();
      }
      await expect(first.getByText("Place unavailable")).toBeInViewport({
        ratio: 0.9,
      });
      await expect.poll(calls).toEqual(ids);

      await later.scrollIntoViewIfNeeded();
      const singleCard = later.getByRole("link");
      await expectCompactPlace(singleCard);
      await expectSinglePlaceControls(later, width);
      await expect(singleCard).toHaveAccessibleName(
        /A long place name that must wrap within the card later.*1 Market St/,
      );
      if (width === 320)
        expect(
          await singleCard
            .locator(".place-card-copy > strong")
            .evaluate((name) => name.scrollWidth > name.clientWidth),
        ).toBe(true);
      await expect.poll(calls).toEqual([...ids, "later"]);
      await page.screenshot({
        path: info.outputPath(`single-place-feed-${width}.png`),
      });
      await first.scrollIntoViewIfNeeded();
      await expect(first.getByText("Place unavailable")).toBeInViewport();
      if (width === 1440) {
        await expectMutedArrow(next);
        await expectDesktopEdge(
          previous,
          first.getByRole("link", { name: /Ferry Building/ }),
          "previous",
        );
        await previous.click();
        await expect(library).toBeInViewport({ ratio: 0.9 });
        await expectMutedArrow(previous);
        await expect(next).toBeEnabled();
      }
      expect(await calls()).toEqual([...ids, "later"]);

      // A detail opened from a direct URL fetches its own tags and leaves the feed paused.
      await page.goto(browseUrl + "&insight=" + lastId);
      const detail = page.getByRole("dialog", { name: lastTitle });
      const dialogCarousel = detail.getByRole("region", {
        name: "Tagged places",
      });
      await expectCompactPlace(dialogCarousel.getByRole("link"));
      await expectSinglePlaceControls(dialogCarousel, width);
      await expect.poll(calls).toEqual(["later"]);
      await detail.getByRole("button", { name: "Close insight" }).click();
      await first.scrollIntoViewIfNeeded();
      await expect(
        first.getByRole("link", { name: /Main Library/ }),
      ).toBeInViewport();
      await expect.poll(calls).toEqual(["later", ...initiallyVisible]);

      await page.goto("/profile");
      const profileCarousel = cards(firstTitle);
      await profileCarousel.scrollIntoViewIfNeeded();
      await expect(
        profileCarousel.getByRole("link", { name: /Main Library/ }),
      ).toBeInViewport();
      await expect.poll(calls).toEqual(initiallyVisible);
      await expect(cards(spacerTitle)).toHaveCount(0);
      if (width === 1440)
        await expectMutedArrow(
          profileCarousel.getByRole("button", { name: "Previous place" }),
        );
      await profileCarousel.getByRole("button", { name: "Next place" }).click();
      await expect(
        profileCarousel.getByRole("group", {
          name: width === 320 ? "2 of 3" : "3 of 3",
        }),
      ).toBeInViewport({ ratio: 0.9 });
      if (width === 1440)
        await expectMutedArrow(
          profileCarousel.getByRole("button", { name: "Next place" }),
        );
      const profileSingle = cards(lastTitle);
      await profileSingle.scrollIntoViewIfNeeded();
      await expectCompactPlace(profileSingle.getByRole("link"));
      await expectSinglePlaceControls(profileSingle, width);
    } finally {
      for (const id of created) {
        await page.request.delete(`/api/insights/${id}`, { headers });
      }
    }
  });
}
