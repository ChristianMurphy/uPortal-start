import { test, expect } from "@playwright/test";
import { config } from "../../general-config";
import { openPortlet } from "../utils/ux-admin-utils";
import { loginViaUrl } from "../utils/ux-general-utils";

/*
 * What Portal Administration does: it lists links to the administration tools.
 * The link to the skin's settings is there only for a user who may change
 * them. It was a portlet, and is an admin page since uPortal 6.
 * admin-pages.spec.ts covers what the admin pages share.
 */
const FNAME = "portal-administration";

const TOOLS: Record<string, Record<string, string>> = {
  "Portal Entity Administration": {
    "Manage Users": "user-administration",
    "Manage portlets": "portlet-admin",
    "Manage groups": "groupsmanager",
    "Manage permissions": "permissionsmanager",
    "Manage DLM Fragments": "fragment-admin",
    "Manage Tenants": "tenant-manager",
  },
  "Portal Administration": {
    "Manage Cache instances": "cache-manager",
    "Toggle JS/CSS Aggregation": "toggle-resources-aggregation",
    "Audit DLM Fragments": "fragment-audit",
  },
  "Import/Export": {
    "Import, Export, and Delete Entities": "ImportExportPortlet",
  },
};

test.describe("Portal Administration", () => {
  test("links to the administration tools", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const content = await openPortlet(page, FNAME);
    for (const [section, tools] of Object.entries(TOOLS)) {
      await expect(
        content.getByRole("heading", { name: section, exact: true }),
      ).toBeVisible();
      for (const [name, fname] of Object.entries(tools)) {
        const href = await content
          .getByRole("link", { name, exact: true })
          .getAttribute("href");
        expect(new URL(href ?? "", page.url()).href).toBe(
          `${config.url}p/${fname}`,
        );
      }
    }
  });

  test("a link opens its tool", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const content = await openPortlet(page, FNAME);
    await content.getByRole("link", { name: "Audit DLM Fragments" }).click();
    await expect(
      page.locator(".up-portlet-wrapper.fragment-audit"),
    ).toBeVisible();
  });

  test("links to the skin's settings", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const content = await openPortlet(page, FNAME);
    const link = content.getByRole("link", { name: "Manage This Skin" });
    await expect(link).toBeVisible();
    const href = (await link.getAttribute("href")) ?? "";
    await page.goto(new URL(href, page.url()).href);
    await expect(
      page.locator(
        ".up-portlet-wrapper.dynamic-respondr-skin [name='PREFdynamicSkinEnabled']",
      ),
    ).not.toHaveCount(0);
  });

  for (const role of ["student", "staff", "faculty"] as const) {
    test(`${role} is sent to the home page instead`, async ({ page }) => {
      await loginViaUrl(page, config.users[role]);
      await page.goto(`${config.url}p/${FNAME}/max/render.uP`);
      await expect(page).toHaveURL(/redirectToDefault=true/);
    });
  }
});
