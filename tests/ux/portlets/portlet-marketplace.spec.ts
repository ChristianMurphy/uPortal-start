import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import {
  Account,
  grantPortlet,
  importLocalAccount,
} from "../utils/local-account-utils";
import {
  deletePortlet,
  publishPortlet,
  uniqueFname,
} from "../utils/published-portlets";
import { layoutTabs } from "../utils/layout-api";
import {
  MarketplaceEntryPage,
  MarketplacePage,
} from "./portlet-marketplace.page";

/*
 * What Portlet Marketplace does today (PortletMarketplaceController): it
 * lists the portlets a user may add, and shows one with its ratings and a menu
 * to add it to a page or to the favorites. ADR 0012 in uPortal maps it to a web
 * component with a REST API.
 *
 * Known defects:
 * - "Search Portlets" searches the names of the categories, not the titles or
 *   descriptions.
 * - No rating can be saved. The page's script calls a function that Bootstrap
 *   5 no longer has, and stops there. The Submit button then sends the form as
 *   an ordinary one, which opens the list again. For the same reason the page
 *   never says whether the user has rated the portlet, or how many characters
 *   of the review are left. A replacement has to save the rating, and then the
 *   last test has to change.
 *
 * Each test signs in as an account of its own, because it changes the user's
 * layout. The portlet it rates is one that it publishes.
 */
test.describe("Portlet Marketplace", () => {
  test.describe.configure({ timeout: 60_000 });

  let admin: APIRequestContext;
  let account: Account;

  test.beforeEach(async ({ playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    account = await importLocalAccount(admin, "market", "Mia");
  });

  test.afterEach(async () => {
    await admin.dispose();
  });

  test("lists the portlets a user may add, by title", async ({ page }) => {
    await loginViaUrl(page, account);
    const marketplace = await MarketplacePage.open(page);
    // The titles from the start of the alphabet. An administrator's list has
    // more of them, such as Attribute Swapper.
    await expect(marketplace.titles.nth(0)).toHaveText(
      "About.com College Life",
    );
    await expect(marketplace.titles.nth(1)).toHaveText("Announcements");
    await expect(marketplace.titles.nth(2)).toHaveText(
      "Basic LTI Portlet (demo)",
    );
    const bookmarks = marketplace.entry("Bookmarks");
    await expect(bookmarks).toContainText("Bookmarks portlet");
    await marketplace.browse("Demonstration");
    await expect(marketplace.entry("Demo Welcome")).toBeVisible();
    await expect(marketplace.entry("Bookmarks")).toHaveCount(0);
    await marketplace.clear();
    await expect(bookmarks).toBeVisible();
  });

  test("searches the categories, not the titles (defect)", async ({ page }) => {
    await loginViaUrl(page, account);
    const marketplace = await MarketplacePage.open(page);
    await marketplace.search.pressSequentially("bookmarks");
    // Defect, note row "Marketplace"
    await expect(marketplace.noMatch).toBeVisible();

    await marketplace.search.fill("");
    await marketplace.search.pressSequentially("demonstration");
    await expect(marketplace.entry("Demo Welcome")).toBeVisible();
    await expect(marketplace.entry("Bookmarks")).toHaveCount(0);
  });

  test("shows a portlet's details and links to it", async ({ page }) => {
    await loginViaUrl(page, account);
    const marketplace = await MarketplacePage.open(page);
    const details = await marketplace.openDetails("Bookmarks");
    await expect(details.title).toHaveText("Bookmarks");
    await expect(details.text("Bookmarks portlet").first()).toBeVisible();
    await expect(details.go).toHaveAttribute("href", /\/p\/bookmarks\//);

    await details.choose("Link to ...");
    await expect(details.link).toHaveValue(/\/p\/bookmarks/);

    const again = await MarketplaceEntryPage.open(page, "bookmarks");
    await again.goBack();
    await expect(marketplace.search).toBeVisible();
  });

  test("adds a portlet to the user's page and to the favorites", async ({
    page,
  }) => {
    await loginViaUrl(page, account);
    const before = await layoutTabs(page.request);
    expect(JSON.stringify(before)).not.toContain("directory");

    const details = await MarketplaceEntryPage.open(page, "directory");
    await details.choose("Welcome");
    await expect(details.notice("has been added to tab")).toBeVisible();
    const after = await layoutTabs(page.request);
    expect(JSON.stringify(after)).toContain("directory");

    await details.choose("My Favorites");
    await expect
      .poll(async () => {
        const favorites = await page.request.get<unknown>(
          `${config.url}api/v6-0/favorites`,
        );
        return favorites.text();
      })
      .toContain("directory");
  });

  test("shows the list in place of a portlet the user may not see", async ({
    page,
  }) => {
    await loginViaUrl(page, account);
    const details = await MarketplaceEntryPage.open(page, "cache-manager");
    await expect(details.text("Browse By")).toBeVisible();
    await expect(details.go).toHaveCount(0);
  });

  test("doesn't save a rating (defect)", async ({ page }) => {
    const fname = uniqueFname("market");
    await publishPortlet(admin, {
      fname,
      title: `Rated ${fname}`,
      portletName: "Snooper",
    });
    try {
      await grantPortlet(admin, account.username, fname, [
        "SUBSCRIBE",
        "BROWSE",
      ]);
      await loginViaUrl(page, account);
      let details = await MarketplaceEntryPage.open(page, fname);
      await expect(details.text("(0 reviews)")).toBeVisible();
      await expect(details.ownStars("4 stars")).not.toBeChecked();

      await details.rate("4 stars");
      await expect(details.ownStars("4 stars")).toBeChecked();
      await details.review.fill("Useful");
      await details.submitRating();
      // Defect, note row "Marketplace"
      await expect(details.text("Browse By")).toBeVisible();

      details = await MarketplaceEntryPage.open(page, fname);
      await expect(details.text("(0 reviews)")).toBeVisible();
      await expect(details.ownStars("4 stars")).not.toBeChecked();
      await expect(details.review).toHaveValue("");
    } finally {
      await deletePortlet(admin, fname);
    }
  });
});
