import { test, expect, Locator, Page } from "@playwright/test";
import { loginViaUrl } from "../utils/ux-general-utils";
import { config } from "../../general-config";

// "what-is-uportal" and "logging-in" are SimpleContentPortlet instances
// deployed in the quickstart data. The same `cms` portlet hosts every
// web-component snippet in the portal (notification-list, customize,
// favorites-carousel, waffle-menu, etc.), so round-tripping content
// through this portlet exercises the foundation those components ride on.
const WHAT_IS_UPORTAL_URL = `${config.url}p/what-is-uportal/max/render.uP`;
const LOGGING_IN_URL = `${config.url}p/logging-in/max/render.uP`;
const WHAT_IS_UPORTAL_CONFIG_URL = `${WHAT_IS_UPORTAL_URL}?pCm=config`;
const LOGGING_IN_CONFIG_URL = `${LOGGING_IN_URL}?pCm=config`;

const content = (page: Page): Locator =>
  page.locator("textarea[id$='content']").first();

/** Opens the configuration page and waits for the editor. */
async function openEditor(page: Page, url: string): Promise<Locator> {
  await page.goto(url);
  const text = page.locator("up-html-editor .ProseMirror").first();
  await expect(text).toBeVisible();
  return text;
}

/** Writes this HTML in the editor's HTML view and saves it. */
async function saveContent(page: Page, html: string): Promise<void> {
  const editor = page.locator("up-html-editor").first();
  await editor.getByRole("button", { name: "Edit HTML" }).click();
  await editor.locator(".cm-content").fill(html);
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await expect(page.locator("up-html-editor")).toHaveCount(0);
}

test.describe("Simple Content Portlet", () => {
  test("renders static content (what-is-uportal)", async ({ page }) => {
    // This portlet instance doesn't require auth — it's on the welcome page
    await page.goto(WHAT_IS_UPORTAL_URL);

    // Should render the content body with portal description text
    await expect(page.locator("body")).toContainText("uPortal");
  });

  test("renders static content (logging-in)", async ({ page }) => {
    await page.goto(LOGGING_IN_URL);

    await expect(page.locator("body")).toContainText(/log/i);
  });

  test("admin can save edited content", async ({ page }) => {
    const marker = `Playwright save round-trip ${Date.now()}`;
    await loginViaUrl(page, config.users.admin);

    await openEditor(page, WHAT_IS_UPORTAL_CONFIG_URL);
    const originalContent = await content(page).inputValue();

    // The portlet goes back to its view after a save, with the new content
    await saveContent(page, `<p>${marker}</p>`);
    await expect(page.locator("body")).toContainText(marker);

    await openEditor(page, WHAT_IS_UPORTAL_CONFIG_URL);
    await saveContent(page, originalContent);
    await expect(page.locator("body")).not.toContainText(marker);
  });

  test("cancel discards unsaved changes", async ({ page }) => {
    const marker = `Playwright cancel-discard ${Date.now()}`;
    await loginViaUrl(page, config.users.admin);
    const text = await openEditor(page, LOGGING_IN_CONFIG_URL);
    await text.click();
    await page.keyboard.type(marker);
    await expect(content(page)).toHaveValue(new RegExp(marker));

    await page
      .getByRole("button", { name: "Return without saving" })
      .first()
      .click();
    await page.goto(LOGGING_IN_URL);
    await expect(page.locator("body")).not.toContainText(marker);
  });
});
