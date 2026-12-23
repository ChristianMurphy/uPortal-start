import { test, expect } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaUrl } from "../utils/ux-general-utils";
import { TenantManagerPage } from "./pages/tenant-manager.page";

/*
 * What the form of Tenant Manager checks today (TenantManagerController). ADR
 * 0012 in uPortal maps it to a server-rendered admin page. Nothing is stored
 * here. tenant-manager-changes.red.spec.ts adds, changes and removes a tenant.
 */
const REQUIRED_USERNAME = "Required; max 100 characters, no spaces";
const REQUIRED_ORG =
  "Required; must match tenantOrg attribute of users in the tenancy";

test.describe("Tenant Manager", () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
  });

  test("asks again for what is missing and keeps the rest", async ({
    page,
  }) => {
    const tenants = await TenantManagerPage.open(page);
    await tenants.add();
    await tenants.field("Name:").fill("abc");
    await tenants.field("Admin Contact Email:").fill("someone@example.org");
    await tenants.submit();

    await expect(tenants.heading).toHaveText("Add a Tenant");
    await expect(
      tenants.problem(
        "Enter tenant name (5 to 32 letters, digits or spaces, in any language)",
      ),
    ).toBeVisible();
    await expect(tenants.problem(REQUIRED_USERNAME)).toBeVisible();
    await expect(tenants.problem(REQUIRED_ORG)).toBeVisible();
    await expect(tenants.field("Name:")).toHaveValue("abc");
    await expect(tenants.field("Admin Contact Email:")).toHaveValue(
      "someone@example.org",
    );

    await tenants.cancel();
    await expect(tenants.tenant("abc")).toHaveCount(0);
  });
});
