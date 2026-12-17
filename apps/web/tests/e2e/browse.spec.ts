import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { insightDetailSchema, type CreateInsight } from "@atlas/shared";
import { test, expect, database } from "./fixtures";

const origin = "http://localhost:5174";
let created: string[] = [];
async function create(page: Page, fields: Partial<CreateInsight> = {}) {
  const response = await page.request.post("/api/insights", {
    headers: { Origin: origin },
    data: {
      body: "Practical atlas advice",
      categorySlugs: ["food"],
      citySlugs: ["tokyo"],
      ...fields,
    },
  });
  expect(response.status()).toBe(201);
  const insight = insightDetailSchema.parse(await response.json());
  created.push(insight.id);
  return insight;
}
async function chooseCity(page: Page, name: string) {
  await page.getByRole("combobox", { name: "Choose a city" }).click();
  await page.getByRole("option", { name, exact: true }).click();
}
const row = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true, includeHidden: true });
const backdropCities = [
  { slug: "tokyo", name: "Tokyo" },
  { slug: "buenos-aires", name: "Buenos Aires" },
  { slug: "san-francisco", name: "San Francisco" },
];
const backdropAsset =
  /\/(?:tokyo|buenos-aires|san-francisco)-(?:mobile|desktop)(?:-[\w-]+)?\.webp(?:\?.*)?$/;
const browsePage = (page: Page) =>
  page.getByRole("region", { name: "Browse insights" });
const backdropStyle = (
  page: Page,
  property:
    "backgroundImage" | "backgroundColor" | "content" = "backgroundImage",
) =>
  browsePage(page).evaluate(
    (element, property) => getComputedStyle(element, "::before")[property],
    property,
  );
const fadeStart = (page: Page) =>
  browsePage(page).evaluate((element) => {
    const gradient = getComputedStyle(element, "::before").backgroundImage;
    const stop = gradient.match(/rgba\(0, 0, 0, 0\) ([\d.]+)px/);
    if (!stop)
      throw new Error("Expected a transparent gradient stop in pixels");
    return element.getBoundingClientRect().top + Number(stop[1]);
  });
const cityPickerInset = (page: Page) =>
  page.getByRole("combobox", { name: "Choose a city" }).evaluate((picker) => {
    const browse = picker.closest(".browse-page")!;
    return (
      picker.getBoundingClientRect().top - browse.getBoundingClientRect().top
    );
  });

test.beforeEach(async ({ signIn }) => {
  created = [];
  await signIn();
});
test.afterEach(async ({ page, signIn }) => {
  for (const id of created) {
    let response = await page.request.delete(`/api/insights/${id}`, {
      headers: { Origin: origin },
    });
    if (response.status() === 401) {
      await database("reset-limits");
      await signIn();
      response = await page.request.delete(`/api/insights/${id}`, {
        headers: { Origin: origin },
      });
    }
    expect([204, 404]).toContain(response.status());
  }
});

test("city versus General search scope, category, sorting, clear, and history", async ({
  page,
}) => {
  await create(page, { title: "Tokyo cafe", body: "café coffee guide" });
  await create(page, {
    title: "General cafe",
    body: "café coffee guide",
    citySlugs: [],
  });
  await create(page, {
    title: "Buenos cafe",
    body: "café coffee guide",
    citySlugs: ["buenos-aires"],
  });
  await create(page, {
    title: "Tokyo commute",
    body: "coffee train guide",
    categorySlugs: ["transportation"],
  });
  await page.goto("/browse?city=tokyo");
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(row(page, "General cafe")).toHaveCount(0);
  const search = page.getByRole("textbox", { name: "Search insights" });
  await search.fill("cafe");
  await search.press("Enter");
  await expect(page).toHaveURL(/q=cafe/);
  await expect(row(page, "General cafe")).toBeVisible();
  await expect(row(page, "Buenos cafe")).toHaveCount(0);
  await expect(row(page, "Tokyo commute")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("sort")).toBe("relevance");
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Food", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Filter and sort insights" }).click();
  await page.getByRole("combobox", { name: "Sort insights" }).click();
  await page.getByRole("option", { name: "Top upvoted" }).click();
  expect(new URL(page.url()).searchParams.get("sort")).toBe("top");
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(row(page, "General cafe")).toHaveCount(0);
  await page.goBack();
  await expect(search).toHaveValue("cafe");
  await expect(row(page, "General cafe")).toBeVisible();
  await chooseCity(page, "General");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(row(page, "General cafe")).toBeVisible();
  for (const q of ["123", "true", '"café coffee"']) {
    await page.goto(`/browse?city=general&q=${encodeURIComponent(q)}`);
    await expect(search).toHaveValue(q);
    await page.reload();
    await expect(search).toHaveValue(q);
  }
});

for (const width of [375, 1440]) {
  test(`city backdrops follow Browse navigation at ${width}px`, async ({
    page,
  }, info) => {
    const size = width < 768 ? "mobile" : "desktop";
    const title = "Landmark backdrop insight";
    await page.setViewportSize({ width, height: 800 });
    for (let index = 0; index < 8; index++) {
      await create(page, {
        title: `Backdrop scroll row ${index + 1}`,
        citySlugs: backdropCities.map(({ slug }) => slug),
      });
    }
    await create(page, {
      title,
      citySlugs: backdropCities.map(({ slug }) => slug),
    });
    await create(page, { title, citySlugs: [] });

    await page.route(backdropAsset, (route) => route.continue());
    const assets: string[] = [];
    page.on("request", (request) => {
      if (backdropAsset.test(request.url())) assets.push(request.url());
    });
    await page.goto("/browse?city=general");
    await expect(row(page, title)).toBeVisible();
    await expect
      .poll(() => cityPickerInset(page))
      .toBe(size === "mobile" ? 12 : 32);
    expect(await backdropStyle(page)).not.toContain("url(");
    expect(assets).toEqual([]);
    await page.screenshot({ path: info.outputPath(`general-${width}.png`) });

    async function captureCity(
      slug: string,
      viewportWidth: number,
      visit: () => Promise<unknown>,
    ) {
      const mobile = viewportWidth < 768;
      const assetName = `${slug}-${mobile ? "mobile" : "desktop"}`;
      const response = page.waitForResponse(
        (candidate) =>
          backdropAsset.test(candidate.url()) &&
          candidate.url().includes(assetName),
      );
      await visit();
      const photo = await response;
      expect(photo.ok()).toBe(true);
      await photo.finished();
      await expect(row(page, title)).toBeInViewport();
      expect(await backdropStyle(page)).toContain(assetName);
      await expect.poll(() => cityPickerInset(page)).toBe(mobile ? 36 : 64);
      const picker = page.getByRole("combobox", { name: "Choose a city" });
      const headingColor = "rgb(36, 36, 36)";
      await expect(picker).toHaveCSS("color", headingColor);
      await expect(picker.locator("svg")).toHaveCSS(
        "color",
        slug === "san-francisco" ? headingColor : "rgb(120, 87, 0)",
      );
      await expect(page.locator(".city-description")).toHaveCSS(
        "color",
        headingColor,
      );
      expect(await fadeStart(page)).toBeCloseTo(816);
      await page.screenshot({
        path: info.outputPath(`${slug}-${viewportWidth}.png`),
      });
    }

    for (const [index, city] of backdropCities.entries()) {
      await captureCity(city.slug, width, () =>
        index === 0
          ? page.goto(`/browse?city=${city.slug}`)
          : chooseCity(page, city.name),
      );
    }
    expect(assets).toHaveLength(backdropCities.length);

    await page.goBack();
    await expect
      .poll(() => backdropStyle(page))
      .toContain(`buenos-aires-${size}`);
    await page.goForward();
    await expect
      .poll(() => backdropStyle(page))
      .toContain(`san-francisco-${size}`);

    const transparent = "rgba(0, 0, 0, 0)";
    for (const element of [
      page.getByRole("combobox", { name: "Choose a city" }),
      page.locator(".city-description"),
      page.getByRole("textbox", { name: "Search insights" }),
    ]) {
      await expect(element).toHaveCSS("background-color", transparent);
    }
    const surface = "rgb(255, 255, 255)";
    const selected = "rgb(255, 247, 220)";
    for (const [element, fill] of [
      [page.getByRole("search"), surface],
      [page.getByRole("button", { name: "Food", exact: true }), surface],
      [
        page.getByRole("button", { name: "All insights", pressed: true }),
        selected,
      ],
      [row(page, title).getByText("Food", { exact: true }), selected],
      [page.locator(".browse-results"), surface],
    ] as const) {
      await expect(element).toHaveCSS("background-color", fill);
    }

    const initialFadeStart = await fadeStart(page);
    await page.evaluate(() => window.scrollTo(0, 240));
    const scroll = await page.evaluate(() => scrollY);
    expect(scroll).toBeGreaterThan(0);
    expect(await fadeStart(page)).toBeCloseTo(initialFadeStart - scroll);
    await page.screenshot({
      path: info.outputPath(`backdrop-scrolled-${width}.png`),
    });
    await page.evaluate(() => window.scrollTo(0, 0));

    if (size === "mobile") {
      await page
        .getByRole("button", { name: "Filter and sort insights" })
        .click();
      await expect(
        page.getByRole("combobox", { name: "Sort insights" }),
      ).toHaveCSS("background-color", surface);
      expect(await fadeStart(page)).toBeCloseTo(initialFadeStart);
      await page.screenshot({ path: info.outputPath("filters-375.png") });

      for (const breakpoint of [767, 768]) {
        await page.setViewportSize({ width: breakpoint, height: 800 });
        for (const city of backdropCities) {
          await captureCity(city.slug, breakpoint, () =>
            page.goto(`/browse?city=${city.slug}`),
          );
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
        }
      }
    }
  });
}

test("a delayed or failed backdrop keeps the first insight in place", async ({
  page,
}, info) => {
  const title = "Insight with a slow backdrop";
  await page.setViewportSize({ width: 375, height: 800 });
  await create(page, { title });
  const tokyoMobile = /\/tokyo-mobile(?:-[\w-]+)?\.webp(?:\?.*)?$/;
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(tokyoMobile, async (route) => {
    await delayed;
    await route.continue();
  });

  const loading = page.waitForRequest(tokyoMobile);
  const loaded = page.waitForResponse(tokyoMobile);
  const insight = row(page, title);
  let initialTop: number | undefined;
  try {
    await page.goto("/browse?city=tokyo", { waitUntil: "domcontentloaded" });
    await loading;
    await expect(insight).toBeVisible();
    await expect.poll(() => cityPickerInset(page)).toBe(36);
    await page.evaluate(() => document.fonts.ready);
    initialTop = (await insight.boundingBox())?.y;
    expect(initialTop).toBeDefined();
  } finally {
    release();
  }
  await (await loaded).finished();
  expect((await insight.boundingBox())?.y).toBe(initialTop);

  await page.unroute(tokyoMobile);
  await page.route(tokyoMobile, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (request) =>
    tokyoMobile.test(request.url()),
  );
  await page.reload();
  await failed;
  await expect(insight).toBeVisible();
  await expect.poll(() => cityPickerInset(page)).toBe(36);
  expect((await insight.boundingBox())?.y).toBe(initialTop);
  const picker = page.getByRole("combobox", { name: "Choose a city" });
  await expect(picker).toHaveCSS("color", "rgb(36, 36, 36)");
  expect(await backdropStyle(page, "backgroundColor")).toBe(
    "rgb(255, 255, 255)",
  );
  await page.keyboard.press("Tab");
  await picker.focus();
  await expect(picker).toHaveCSS("outline-color", "rgb(120, 87, 0)");
  await page.screenshot({ path: info.outputPath("backdrop-unavailable.png") });

  // A one-result feed still has room below the fold to finish the fade.
  const photoHeight = await browsePage(page).evaluate((section) =>
    Number.parseFloat(getComputedStyle(section, "::before").height),
  );
  const browseBounds = await browsePage(page).boundingBox();
  expect(browseBounds!.height).toBeGreaterThanOrEqual(photoHeight);
  expect(await fadeStart(page)).toBeCloseTo(816);

  await page.emulateMedia({ forcedColors: "active" });
  await expect.poll(() => cityPickerInset(page)).toBe(12);
  await expect.poll(() => backdropStyle(page, "content")).toBe("none");
  await expect(
    insight.getByRole("link", { name: /^Read insight/ }),
  ).toBeVisible();
});

test("numbered pagination, URL normalization, and out-of-range correction", async ({
  page,
}, info) => {
  for (let index = 0; index < 22; index++)
    await create(page, { title: `Paged insight ${index}` });
  await page.goto("/browse?city=tokyo&page=2");
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Page 2", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("21–22 of 22 insights")).toBeVisible();
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(20);
  const lastLink = page
    .getByRole("article")
    .last()
    .getByRole("link", { name: /^Read insight/ });
  await lastLink.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  expect(scroll).toBeGreaterThan(0);
  await lastLink.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(lastLink).toBeFocused();
  await expect
    .poll(async () =>
      Math.abs((await page.evaluate(() => window.scrollY)) - scroll),
    )
    .toBeLessThan(2);
  await page.goBack();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.goto("/browse?city=tokyo&page=999");
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.goto(
    "/browse?city=tokyo&page=-1&sort=relevance&category=invalid&insight=invalid&unknown=1",
  );
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("page"))
    .toBe("1");
  const params = new URL(page.url()).searchParams;
  expect(params.get("sort")).toBe("newest");
  expect(params.has("category")).toBe(false);
  expect(params.has("insight")).toBe(false);
  expect(params.has("unknown")).toBe(false);
  await page.getByRole("button", { name: "Page 2", exact: true }).click();
  await page.getByRole("button", { name: "Shopping", exact: true }).click();
  await expect(page.getByText("No matching insights")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("page")).toBe("1");

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/browse?city=tokyo");
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("article").nth(5).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("mobile-feed-scrolled.png") });
});

test("details preserve filters, scroll, focus, refresh, direct entry, and history", async ({
  page,
}) => {
  const insight = await create(page, {
    title: "Shareable advice",
    body: "First line\n\nSecond line",
    sourceUrl: "https://example.com/advice",
    places: [{ googlePlaceId: "browser-place-reference" }],
  });
  await page.goto("/browse?city=tokyo&category=food");
  const link = row(page, "Shareable advice").getByRole("link", {
    name: /^Read insight/,
  });
  await link.focus();
  const scroll = await page.evaluate(() => window.scrollY);
  await link.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("dialog").getByText("First line\n\nSecond line"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /View source/ })).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  await expect(
    page.getByRole("dialog").getByText("1 place", { exact: true }),
  ).toBeVisible();
  const url = page.url();
  expect(new URL(url).searchParams.get("insight")).toBe(insight.id);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await page.goForward();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Shareable advice" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close insight" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("category")).toBe("food");
  await page.goto(url);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/browse");
  await expect(
    page.getByRole("heading", { name: "Browse insights" }),
  ).toBeFocused();
});

test("vote failures, duplicate prevention, shared counts, and top-sort refresh", async ({
  page,
}) => {
  const insight = await create(page, { title: "Vote on this" });
  await create(page, { title: "Newer advice" });
  await page.goto("/browse?city=tokyo&sort=top");
  await row(page, "Vote on this")
    .getByRole("link", { name: /^Read insight/ })
    .click();
  const dialog = page.getByRole("dialog");
  let fail = true;
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route(`**/api/insights/${insight.id}/vote`, async (route) => {
    requests++;
    if (fail) await route.fulfill({ status: 503, json: {} });
    else {
      await delayed;
      await route.continue();
    }
  });
  await dialog.getByRole("button", { name: "Upvote insight" }).click();
  await expect(dialog.getByRole("alert")).toContainText("unavailable");
  fail = false;
  await dialog.getByRole("button", { name: "Retry vote" }).click();
  await expect(
    dialog.getByRole("button", { name: "Upvote insight" }),
  ).toBeDisabled();
  // The underlying feed control participates in the same mutation lock.
  await expect(
    row(page, "Vote on this").getByRole("button", {
      name: "Upvote insight",
      includeHidden: true,
    }),
  ).toBeDisabled();
  release();
  await expect(
    dialog.getByRole("button", { name: "Remove upvote" }),
  ).toHaveText("1");
  expect(requests).toBe(2);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("article").first()).toHaveAttribute(
    "aria-label",
    "Vote on this",
  );
  await expect(
    row(page, "Vote on this").getByRole("button", { name: "Remove upvote" }),
  ).toHaveText("1");
  await page.unroute(`**/api/insights/${insight.id}/vote`);
  await row(page, "Vote on this")
    .getByRole("button", { name: "Remove upvote" })
    .click();
  await expect(
    row(page, "Vote on this").getByRole("button", { name: "Upvote insight" }),
  ).toHaveText("0");
  await row(page, "Vote on this")
    .getByRole("link", { name: /^Read insight/ })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Upvote insight" }),
  ).toHaveText("0");
});

test("feed retry, empty results, and session expiry", async ({ page }) => {
  await create(page, { title: "Retry advice" });
  await page.route("**/api/insights?*", (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto("/browse?city=tokyo");
  await expect(page.getByRole("alert")).toContainText("unavailable");
  await page.unroute("**/api/insights?*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(row(page, "Retry advice")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Search insights" })
    .fill("nomatchesanywhere");
  await expect(page.getByText("No matching insights")).toBeVisible();
  await database("revoke-sessions");
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("superseded real search responses cannot replace newer results", async ({
  page,
}) => {
  await create(page, { title: "Coffee advice", body: "coffee" });
  await create(page, { title: "Tea advice", body: "tea" });
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let captured!: () => void;
  const arrived = new Promise<void>((resolve) => {
    captured = resolve;
  });
  await page.route("**/api/insights?*", async (route) => {
    if (new URL(route.request().url()).searchParams.get("q") === "coffee") {
      const response = await route.fetch();
      captured();
      await delayed;
      await route.fulfill({ response }).catch(() => {});
    } else await route.continue();
  });
  await page.goto("/browse?city=tokyo");
  const search = page.getByRole("textbox", { name: "Search insights" });
  await search.fill("coffee");
  await search.press("Enter");
  await arrived;
  await expect(
    page.getByText("Loading insights…", { exact: true }),
  ).toBeVisible();
  await search.fill("tea");
  await search.press("Enter");
  await expect(row(page, "Tea advice")).toBeVisible();
  release();
  await expect(row(page, "Coffee advice")).toHaveCount(0);
  await expect(search).toHaveValue("tea");
});

for (const width of [320, 1440]) {
  for (const entry of [
    { list: "Browse", path: "/browse?city=tokyo", heading: "Browse insights" },
    { list: "My insights", path: "/profile?page=1", heading: "My profile" },
  ]) {
    test(`compact ${entry.list} detail fallback states at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      const insight = await create(page, { title: "Retry advice" });
      const detailUrl = `**/api/insights/${insight.id}`;
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(detailUrl, async (route) => {
        await pending;
        await route.fulfill({ status: 503, json: {} });
      });

      await page.goto(entry.path);
      const read = row(page, "Retry advice").getByRole("link", {
        name: /^Read insight/,
      });
      const dialog = page.getByRole("dialog");
      try {
        await read.click();
        const status = dialog.getByRole("region", { name: "Request status" });
        await expect(status.getByRole("status")).toHaveText("Loading insight…");
        await expect(status).toHaveCSS("min-height", "0px");
        await expect(
          dialog.getByRole("button", { name: "Close insight" }),
        ).toBeFocused();
      } finally {
        release();
      }
      await expect(dialog.getByRole("alert")).toContainText("unavailable");
      await page.unroute(detailUrl);
      await dialog.getByRole("button", { name: "Try again" }).click();
      await expect(
        dialog.getByRole("heading", { name: "Retry advice" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(read).toBeFocused();

      await page.goto(`${entry.path}&insight=${randomUUID()}`);
      await expect(
        dialog.getByRole("heading", { name: "Insight not found" }),
      ).toBeVisible();
      const back = dialog.getByRole("button", {
        name: `Back to ${entry.list}`,
      });
      await expect(back).toBeInViewport();
      await back.click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: entry.heading }),
      ).toBeFocused();
    });
  }

  test(`compact Browse details, long content, and focus at ${width}px`, async ({
    page,
  }, info) => {
    const mobile = width === 320;
    const title =
      "Tokyo advice for Minervans writing their first rotation guide with friends";
    const body = `Long advice with a preserved paragraph break.\n\n${"東京 café longcontent ".repeat(120)}${"x".repeat(250)}`;
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const insight = await create(page, {
      title,
      body,
      categorySlugs: [
        "transportation",
        "health-fitness",
        "study-work",
        "activities",
        "living",
        "shopping",
        "food",
        "travel",
      ],
      citySlugs: ["tokyo", "san-francisco", "buenos-aires"],
      sourceUrl: "https://example.com/advice",
      places: [{ googlePlaceId: "browser-accessibility-reference" }],
    });
    await page.goto("/browse?city=tokyo");
    await expect(page.getByRole("article")).toHaveCount(1);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath(`feed-${width}.png`),
      fullPage: true,
    });
    const link = page
      .getByRole("article")
      .getByRole("link", { name: /^Read insight/ });
    await link.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: title });
    const heading = dialog.getByRole("heading", { name: title });
    const advice = dialog.locator(".insight-prose");
    const source = dialog.getByRole("link", { name: /View source/ });
    const vote = dialog.getByRole("button", { name: /Upvote insight/ });
    const places = dialog.getByText("1 place", { exact: true });
    const notice = dialog.getByText("Place details are coming soon.");
    const metadata = dialog.locator(".insight-meta");
    const close = dialog.getByRole("button", { name: "Close insight" });
    const actions = dialog.getByRole("button", { name: "Insight actions" });

    await expect(heading).toHaveCSS("font-size", "20px");
    await expect(advice).toBeInViewport();
    await expect(advice).toHaveJSProperty("textContent", body);
    await expect(advice).toHaveCSS("white-space", "pre-wrap");
    await expect(advice).toHaveCSS("font-size", "16px");
    await expect(dialog).toHaveCSS("padding-top", mobile ? "12px" : "18px");
    await expect(dialog).toHaveCSS("padding-left", mobile ? "16px" : "20px");
    await expect(source).toHaveAttribute("href", "https://example.com/advice");
    await expect(source).toHaveAttribute("target", "_blank");
    await expect(metadata.locator(".badge")).toHaveCount(8);
    await expect(metadata).toContainText(
      insight.cities.map(({ name }) => name).join(" · "),
    );

    const bounds = await dialog.boundingBox();
    expect(bounds!.width).toBe(mobile ? width : 600);
    if (mobile) {
      expect(bounds!.height).toBe(800);
      for (const control of [actions, close, source, vote])
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(
          44,
        );
      const badges = metadata.locator(".badge");
      expect((await badges.last().boundingBox())!.y).toBeGreaterThan(
        (await badges.first().boundingBox())!.y,
      );
    }
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth === element.clientWidth,
      ),
    ).toBe(true);
    const headingBounds = (await heading.boundingBox())!;
    expect(headingBounds.x + headingBounds.width).toBeLessThanOrEqual(
      (await actions.boundingBox())!.x,
    );
    const adviceBounds = (await advice.boundingBox())!;
    expect(adviceBounds.y).toBeGreaterThan(
      headingBounds.y + headingBounds.height,
    );
    expect((await source.boundingBox())!.y).toBeGreaterThan(
      adviceBounds.y + adviceBounds.height,
    );
    expect((await places.boundingBox())!.x).toBeGreaterThan(
      (await vote.boundingBox())!.x,
    );
    expect((await notice.boundingBox())!.y).toBeGreaterThan(
      (await places.boundingBox())!.y,
    );
    expect((await metadata.boundingBox())!.y).toBeGreaterThan(
      (await notice.boundingBox())!.y,
    );
    await page.screenshot({ path: info.outputPath(`detail-${width}.png`) });
    await close.focus();
    await page.keyboard.press("Tab");
    await expect(source).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(vote).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(actions).toBeFocused();
    await metadata.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath(`detail-footer-${width}.png`),
    });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(link).toBeFocused();
  });
}
