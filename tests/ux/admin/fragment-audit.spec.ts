import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import { grantPortlet, importLocalAccount } from "../utils/local-account-utils";
import { FragmentAuditPage } from "./pages/fragment-audit.page";

/*
 * What Fragment Audit does today (the fragment-audit Web Flow, whose page
 * reads /api/fragmentList): it lists every fragment with its owner,
 * precedence, audience and portlets, the highest precedence first. ADR 0012
 * in uPortal maps it to a server-rendered admin page. It only reads.
 *
 * The expected values come from data/quickstart. Other specs may add
 * fragments while this one runs, so it doesn't count them.
 */
test.describe("Fragment Audit", () => {
  test("shows each fragment's owner, precedence, audience and portlets", async ({
    page,
  }) => {
    await loginViaUrl(page, config.users.admin);
    const audit = await FragmentAuditPage.open(page);
    await expect(audit.introduction).toBeVisible();

    const academics = audit.fragment("Academics");
    await expect(academics.card).toContainText(/Owner:\s*academics-lo/);
    await expect(academics.card).toContainText(/Precedence:\s*50/);
    await expect(academics.audience).toHaveText([
      "((MEMBER OF 'Students' OR ANY DESCENDANT GROUP) || (MEMBER OF 'Faculty' OR ANY DESCENDANT GROUP))",
    ]);
    await expect(academics.portlets).toHaveText([
      "Announcements",
      "Courses",
      "Basic LTI Portlet (demo)",
    ]);

    // A fragment without portlets of its own
    const favorites = audit.fragment("_favorite");
    await expect(favorites.card).toContainText(/Owner:\s*favorite-lo/);
    await expect(favorites.card).toContainText(/Precedence:\s*80/);
    await expect(favorites.portlets).toHaveCount(0);
  });

  test("lists the fragments by precedence, the highest first", async ({
    page,
  }) => {
    await loginViaUrl(page, config.users.admin);
    const audit = await FragmentAuditPage.open(page);
    await expect(audit.fragment("Staff").card).toBeVisible();
    const names = await audit.names.allInnerTexts();
    const quickstart = names.filter((name) =>
      ["Academics", "Tenant Admin", "Welcome"].includes(name),
    );
    expect(quickstart).toEqual(["Tenant Admin", "Welcome", "Academics"]);
  });

  test("lists nothing for a user who isn't an administrator", async ({
    page,
    playwright,
  }) => {
    const admin: APIRequestContext = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    const account = await importLocalAccount(admin, "audit", "Aud");
    await grantPortlet(admin, account.username, "fragment-audit");
    await admin.dispose();
    await loginViaUrl(page, account);

    const audit = await FragmentAuditPage.open(page);
    await expect(audit.introduction).toBeVisible();
    await expect(audit.names).toHaveCount(0);
  });
});
