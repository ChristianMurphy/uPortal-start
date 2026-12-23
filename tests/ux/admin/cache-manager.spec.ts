import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import { importLocalAccount } from "../utils/local-account-utils";
import {
  deletePortlet,
  publishPortlet,
  uniqueFname,
} from "../utils/published-portlets";
import { CacheManagerPage } from "./pages/cache-manager.page";
import { SqlQueryPage } from "./pages/sql-query.page";

/*
 * What Cache Manager does today (the cache-manager Web Flow): it lists the
 * portal's caches with their use, shows the statistics of one, and empties one
 * or all after a question. ADR 0012 in uPortal maps it to a server-rendered
 * admin page.
 *
 * The cache that the spec empties holds the rows of SQL Query portlets. No
 * other spec depends on it. The spec asks to empty all caches and cancels,
 * because that would slow down the specs that run next to it.
 */
const SQL_CACHE =
  "org.apereo.portal.portlets.sqlquery.SqlQueryPortletController.queryResults";

test.describe("Cache Manager", () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
  });

  test("keeps the rows of a SQL Query portlet until its cache is emptied", async ({
    page,
    playwright,
  }) => {
    const admin: APIRequestContext = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    const fname = uniqueFname("sql");
    const prefix = `sqlrow-${Date.now()}`;
    const sql = `select user_name from up_person_dir where user_name like '${prefix}%' order by user_name`;
    const first = await importLocalAccount(admin, prefix, "Rowan");
    const portlet = { fname, title: fname, portletName: "SqlQuery" };
    try {
      await publishPortlet(admin, {
        ...portlet,
        preferences: { sql, cacheName: SQL_CACHE },
      });
      let results = await SqlQueryPage.open(page, fname);
      await expect(results.cells).toHaveText([first.username]);
      const second = await importLocalAccount(admin, prefix, "Rowena");
      results = await SqlQueryPage.open(page, fname);
      await expect(results.cells).toHaveText([first.username]);

      let caches = await CacheManagerPage.open(page);
      await caches.askToEmpty(SQL_CACHE);
      await expect(
        caches.text(
          `Are you sure you want to remove all elements from ${SQL_CACHE}?`,
        ),
      ).toBeVisible();
      await caches.cancel();
      results = await SqlQueryPage.open(page, fname);
      await expect(results.cells).toHaveText([first.username]);

      caches = await CacheManagerPage.open(page);
      await caches.askToEmpty(SQL_CACHE);
      await caches.emptyCache();
      await expect(caches.cache(SQL_CACHE)).toBeVisible();
      results = await SqlQueryPage.open(page, fname);
      await expect(results.cells).toHaveText([first.username, second.username]);

      // Without a cache name, every view runs the query
      await publishPortlet(admin, {
        ...portlet,
        preferences: { sql, cacheName: "" },
      });
      const third = await importLocalAccount(admin, prefix, "Roxy");
      results = await SqlQueryPage.open(page, fname);
      await expect(results.cells).toHaveText([
        first.username,
        second.username,
        third.username,
      ]);
    } finally {
      await deletePortlet(admin, fname);
      await admin.dispose();
    }
  });

  test("shows the statistics of a cache", async ({ page }) => {
    const caches = await CacheManagerPage.open(page);
    await expect(caches.cache(SQL_CACHE)).toContainText("hits");
    await caches.openStatistics(SQL_CACHE);
    await expect(caches.heading("Cache Statistics")).toBeVisible();
    await expect(caches.heading(SQL_CACHE)).toBeVisible();
    await expect(caches.statistic("Cache hits")).toHaveText(/^\d+$/);
    await expect(caches.statistic("Cache misses")).toHaveText(/^\d+$/);

    await caches.cancel();
    await expect(caches.cache(SQL_CACHE)).toBeVisible();
  });

  test("asks before it empties all caches", async ({ page }) => {
    const caches = await CacheManagerPage.open(page);
    await caches.askToEmptyAll();
    await expect(
      caches.text(
        "Are you sure you want to remove all elements from all caches?",
      ),
    ).toBeVisible();
    await caches.cancel();
    await expect(caches.cache(SQL_CACHE)).toBeVisible();
  });
});
