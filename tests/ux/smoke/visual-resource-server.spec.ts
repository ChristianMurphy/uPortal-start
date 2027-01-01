import { test, expect, Page } from "@playwright/test";
import { config } from "../../general-config";
import {
  loginViaUrl,
  waitForPortalRequestsToSettle,
} from "../utils/ux-general-utils";

/*
 * Visual smoke for the resource-server consolidation:
 *   1. Hit each key page.
 *   2. Capture a screenshot.
 *   3. Fail if any /ResourceServingWebapp/ URL is requested (catches stale
 *      legacy paths in HTML/skin output).
 *   4. Fail if any request 4xx/5xxs (catches broken paths).
 *   5. Fail if the page logs a console error.
 *
 * This is intentionally not part of the regular Playwright run — it's
 * designed for one-off verification after changes that move resource
 * paths around. Drop into ux/smoke/ so it runs alongside the other smoke
 * specs when invoked.
 */

interface NetIssue {
  url: string;
  status?: number;
  reason: string;
}

/*
 * How each engine reports a request it cancelled because the page went away:
 * Chromium, WebKit, Firefox. The landing page after loginViaUrl starts
 * /api/portletList (the search launcher's autosuggest); loginViaUrl waits for
 * *.uP requests only, so the next goto can cancel it.
 */
const CANCELLED_BY_BROWSER = new Set([
  "net::ERR_ABORTED",
  "Load request cancelled",
  "NS_BINDING_ABORTED",
]);

interface Listeners {
  consoleErrors: string[];
  netIssues: NetIssue[];
  legacyHits: string[];
}

/*
 * Leaves the page that is open before it listens. A page that is left cancels
 * its running requests, and a script of it can log that as an error, which
 * would count against the page under test.
 */
async function attachListeners(page: Page): Promise<Listeners> {
  await page.goto("about:blank");
  const consoleErrors: string[] = [];
  const netIssues: NetIssue[] = [];
  const legacyHits: string[] = [];

  page.on("console", (message) => {
    if (message.type() !== "error") return;
    consoleErrors.push(message.text());
  });

  page.on("response", (resp) => {
    const url = resp.url();
    const status = resp.status();
    if (url.includes("/ResourceServingWebapp/")) {
      legacyHits.push(url);
    }
    if (status >= 400) {
      // Ignore favicon and tracking pixels that often 404 on dev installs.
      if (/favicon\.ico|google-analytics|gtag/.test(url)) return;
      netIssues.push({ url, status, reason: `HTTP ${status}` });
    }
  });

  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "request failed";
    // A request the browser cancels because its page goes away (navigation
    // or teardown) is not a server issue. Ignore it, in each engine's words.
    if (CANCELLED_BY_BROWSER.has(reason)) return;
    netIssues.push({ url: request.url(), reason });
  });

  return { consoleErrors, netIssues, legacyHits };
}

/*
 * Simple Content's configuration page loads the HTML editor after the page,
 * and shows a plain text box if that fails.
 */
async function waitForHtmlEditor(page: Page): Promise<void> {
  await expect(page.locator("up-html-editor .ProseMirror").first()).toBeVisible({
    timeout: 15_000,
  });
}

async function smokePage(
  page: Page,
  url: string,
  screenshot: string,
  waitForPage?: (page: Page) => Promise<void>
): Promise<void> {
  const listeners = await attachListeners(page);

  await page.goto(url, { waitUntil: "load" });
  // Wait for the portal page body to be present so we know the skin
  // descriptors have been parsed and resource-tag URLs have fired.
  await expect(page.locator("body")).toBeVisible();
  // Allow trailing portlet AJAX to start before snapshotting.
  await page.waitForLoadState("domcontentloaded");
  if (waitForPage) await waitForPage(page);

  await page.screenshot({
    path: `test-results/visual-smoke/${screenshot}.png`,
    fullPage: true,
  });

  expect(listeners.legacyHits, `legacy /ResourceServingWebapp/ URLs requested at ${url}`).toEqual([]);
  expect(listeners.netIssues, `network failures at ${url}`).toEqual([]);
  expect(listeners.consoleErrors, `console errors at ${url}`).toEqual([]);
}

test.describe("Visual resource-server smoke", () => {
  test("guest welcome", async ({ page }) => {
    await smokePage(page, config.url, "guest-welcome");
  });

  test("admin home", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    await smokePage(page, config.url, "admin-home");
  });

  test("student home (with portlet thumbnails)", async ({ page }) => {
    await loginViaUrl(page, config.users.student);
    await smokePage(page, config.url, "student-home");
  });

  test("Simple Content config shows the HTML editor", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    await smokePage(
      page,
      config.url + "p/please-register/normal/render.uP?pCm=config",
      "simple-content-config",
      waitForHtmlEditor
    );
  });

  // NewsReader exercises the custom mini-template engine added to news.js
  // when Handlebars 3.0.3 was removed. If the renderer is broken, raw
  // {{...}} placeholders leak through OR the JS throws a console error.
  test("news portlet renders without Handlebars", async ({ page }) => {
    await loginViaUrl(page, config.users.student);
    const listeners = await attachListeners(page);
    await page.goto(config.url + "p/chronicle-wired/max/render.uP", {
      waitUntil: "load",
    });
    // Wait for the news-feeds AJAX (a *.uP resource request) and the rendering
    // in its callbacks to finish, instead of a fixed 3 seconds (MOD-I345).
    await waitForPortalRequestsToSettle(page);
    // innerText excludes <script type="text/template"> bodies; textContent would
    // include the template source (which legitimately contains {{var}} syntax)
    // and trigger a false positive in the assertion below.
    // eslint-disable-next-line unicorn/prefer-dom-node-text-content
    const bodyText = await page.locator("body").innerText();
    await page.screenshot({
      path: "test-results/visual-smoke/news-portlet.png",
      fullPage: true,
    });
    expect(bodyText, "raw {{...}} placeholders visible in rendered DOM").not.toMatch(
      /{{[#/]?[A-Za-z]/
    );
    expect(listeners.legacyHits, "legacy /ResourceServingWebapp/ URLs requested").toEqual([]);
    expect(listeners.consoleErrors, "console errors").toEqual([]);
  });

  // uportal-links is a Simple Content portlet. Its configuration page renders
  // only for admins.
  test("uportal-links config loads no /ResourceServingWebapp/ resources", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    await smokePage(
      page,
      config.url + "p/uportal-links/max/render.uP?pCm=config",
      "uportal-links-config",
      waitForHtmlEditor
    );
  });
});
