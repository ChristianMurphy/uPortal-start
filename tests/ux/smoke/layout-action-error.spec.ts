import { test, expect } from "@playwright/test";
import {
  loginViaUrl,
  logout,
  openDropdown,
  waitForPortalRequestsToSettle,
} from "../utils/ux-general-utils";
import { ownUser } from "../utils/own-users";
import { LAYOUT_API } from "../utils/layout-api";
import { setUserLocale } from "../utils/user-locale";

/*
 * What the page shows when it can't save a layout change (MOD-I534). The
 * page has already made the change by then, so without a message the user
 * takes it for saved. The test answers the layout API's POST itself, so the
 * user's layout stays as it is. It changes the user's language, so it signs
 * in as a user of its own.
 */
const LANGUAGES = [
  {
    code: "en_US",
    message:
      "Your change to the page wasn't saved. Reload the page to see your saved layout.",
    close: "Close",
  },
  {
    code: "es_ES",
    message:
      "No se guardó el cambio en la página. Vuelva a cargar la página para ver el diseño guardado.",
    close: "Cerrar",
  },
  {
    code: "fr_FR",
    message:
      "La modification de la page n'a pas été enregistrée. Rechargez la page pour voir la mise en page enregistrée.",
    close: "Fermer",
  },
];

test.describe("A layout change that isn't saved", () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUrl(page, ownUser("layouterror"));
  });

  test.afterEach(async ({ page }) => {
    await setUserLocale(page, "en_US");
    await logout(page);
  });

  test("tells the user, in the user's language", async ({ page }) => {
    await page.route(LAYOUT_API, async (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, json: { error: "from the test" } })
        : route.continue(),
    );

    for (const { code, message, close } of LANGUAGES) {
      await test.step(code, async () => {
        await setUserLocale(page, code);
        await page.reload();
        await waitForPortalRequestsToSettle(page);

        const removable = page.locator(
          ".up-portlet-wrapper:has(.up-portlet-options-item.remove)",
        );
        const before = await removable.count();
        const portlet = removable.first();
        await openDropdown(
          portlet.locator(".portlet-options-menu .dropdown-toggle").first(),
        );
        await portlet.locator(".up-portlet-options-item.remove a").click();
        await page.getByRole("button", { name: "OK", exact: true }).click();

        const alert = page.getByRole("alert").filter({ hasText: message });
        await expect(alert).toBeVisible();
        await expect(removable).toHaveCount(before - 1);
        await alert.getByRole("button", { name: close }).click();
        await expect(alert).toHaveCount(0);
      });
    }
  });
});
