import AxeBuilder from "@axe-core/playwright";
import { test, expect, Locator, Page } from "@playwright/test";
import { config } from "../../general-config";
import { openPortlet } from "../utils/ux-admin-utils";
import { loginViaUrl } from "../utils/ux-general-utils";

/*
 * The window that shows a portlet's settings (CONFIG mode) over the page
 * (modern-config-lightbox.js in uPortal), used with a keyboard only.
 *
 * The link to the skin's settings can be reached with Tab. The Configure link
 * of a portlet in a region is hidden without the pointer over the portlet, so
 * the second test needs the pointer to show it (known defect).
 */
function settingsWindow(page: Page): Locator {
  return page.locator("#config-lightbox");
}

/** Whether the element with the focus is the locator's or inside it. */
async function hasFocus(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) =>
    element.contains(document.activeElement),
  );
}

/** Press Tab until the element has the focus, as a keyboard user does. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  for (let presses = 0; presses < 200; presses += 1) {
    if (await hasFocus(target)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Tab never reached the element");
}

/** The open window has a role, a name and the focus, and is all there is. */
async function expectUsable(
  page: Page,
  name: string,
  link: Locator,
): Promise<void> {
  const window = page.getByRole("dialog", { name, exact: true });
  await expect(window).toHaveAttribute("aria-modal", "true");
  await expect.poll(async () => hasFocus(window)).toBe(true);
  expect(
    await link.evaluate((element) => element.closest("[inert]") !== null),
  ).toBe(true);
  for (let presses = 0; presses < 30; presses += 1) {
    await page.keyboard.press("Tab");
    expect(await hasFocus(window), `after ${presses + 1} times Tab`).toBe(true);
  }
}

test.describe("The window with a portlet's settings", () => {
  test("opens, keeps the focus and gives it back", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const content = await openPortlet(page, "portal-administration");
    const link = content.getByRole("link", { name: "Manage This Skin" });
    const window = settingsWindow(page);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/action.uP")) {
        posts.push(request.url());
      }
    });

    await tabTo(page, link);
    await page.keyboard.press("Enter");
    const cancel = window.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeVisible();
    await expectUsable(page, "Manage This Skin", link);
    const results = await new AxeBuilder({ page })
      .include("#config-lightbox")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);

    await tabTo(page, cancel);
    await page.keyboard.press("Enter");
    await expect(window).toBeHidden();
    await expect(link).toBeFocused();
    expect(posts).toEqual([]);

    // The page works again, and so does the window
    await page.keyboard.press("Enter");
    await expect(cancel).toBeVisible();
    await expect.poll(async () => hasFocus(window)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(window).toBeHidden();
    await expect(link).toBeFocused();
    await expect(page.locator("[inert]")).toHaveCount(0);
  });

  test("works for a portlet whose Cancel submits a form", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const portlet = page.locator("section.up-portlet-wrapper.legal-footer");
    await portlet.hover();
    const link = portlet.locator("a.configure");
    await expect(link).toBeVisible();
    await link.press("Enter");

    const window = settingsWindow(page);
    await expect(window.locator("form").first()).toBeVisible();
    await expectUsable(page, "Configure: Legal Footer", link);
    // The pointer has left the portlet, and its link is hidden again
    await page.mouse.move(0, 0);
    await expect(link).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(window).toBeHidden();
    await expect.poll(async () => hasFocus(portlet)).toBe(true);

    await portlet.hover();
    await expect(link).toBeVisible();
    await link.press("Enter");
    const cancel = window.locator("button[name='cancel']");
    await tabTo(page, cancel);
    await Promise.all([
      page.waitForEvent("load"),
      page.keyboard.press("Enter"),
    ]);
    await expect(window).toBeHidden();
    await expect(portlet).toBeVisible();
  });
});
