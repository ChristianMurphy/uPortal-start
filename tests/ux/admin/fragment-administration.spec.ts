import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import { defect } from "../utils/known-defect";
import {
  Account,
  grantPortlet,
  grantUsersPermission,
  importLocalAccount,
} from "../utils/local-account-utils";
import {
  FragmentAdministrationPage,
  FragmentBanner,
} from "./pages/fragment-administration.page";

/*
 * What Fragment Administration and Exit Fragment Administration do today
 * (the fragment-administration and exit-fragment-administration Web Flows).
 * ADR 0012 in uPortal maps both to server-rendered admin pages.
 *
 * The list offers the fragments whose owner the user may impersonate (the
 * IMPERSONATE activity of UP_USERS). Choosing one signs the user in as the
 * fragment's owner, whose pages carry a banner with an Exit button. Exit
 * signs the user in as before.
 *
 * Known defect (uPortal 5.17): "Go" without a choice sends the value NONE as
 * the owner. A user with limited permissions gets the portal's error, which
 * the last test records. Someone who may impersonate everyone, such as admin,
 * is signed in as a new portal user called NONE. No test does that, because
 * the user would stay in the database.
 *
 * Each test imports its own account, which may impersonate the owners of the
 * Tenant Admin and Admin fragments. Only the owner of Tenant Admin is ever
 * signed in: no user of another spec sees that fragment. Nothing changes its
 * layout.
 */
const TENANT_ADMIN = { name: "Tenant Admin", owner: "tenant-admin-lo" };
const ADMIN = { name: "Admin", owner: "admin-lo" };
const NOT_ALLOWED = { name: "Staff", owner: "staff-lo" };

async function expectSignedInAs(page: Page, account: Account): Promise<void> {
  await expect(
    page.getByText(`You are signed in as ${account.displayName}`),
  ).toBeVisible();
}

test.describe("Fragment Administration", () => {
  test.describe.configure({ timeout: 60_000 });

  let admin: APIRequestContext;
  let account: Account;

  test.beforeEach(async ({ page, playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    account = await importLocalAccount(admin, "fragments", "Frida");
    await grantPortlet(admin, account.username, "fragment-admin");
    await grantUsersPermission(admin, account.username, "IMPERSONATE", [
      TENANT_ADMIN.owner,
      ADMIN.owner,
    ]);
    await loginViaUrl(page, account);
  });

  test.afterEach(async () => {
    await admin.dispose();
  });

  test("offers only the fragments whose owner the user may impersonate", async ({
    page,
  }) => {
    const fragments = await FragmentAdministrationPage.open(page);
    // Nothing is chosen yet
    await expect(fragments.fragments).toHaveValue("NONE");
    expect(await fragments.fragmentNames()).toEqual([
      ADMIN.name,
      TENANT_ADMIN.name,
    ]);
  });

  test("offers an administrator every fragment", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await loginViaUrl(page, config.users.admin);
    const fragments = await FragmentAdministrationPage.open(page);
    expect(await fragments.fragmentNames()).toEqual(
      expect.arrayContaining([
        "Academics",
        ADMIN.name,
        "All",
        "Authenticated",
        "Campus",
        "Developer",
        "Guests",
        "Non-Tenants",
        NOT_ALLOWED.name,
        TENANT_ADMIN.name,
        "Welcome",
      ]),
    );
    await context.close();
  });

  test("signs the user in as the fragment's owner, and Exit back again", async ({
    page,
  }) => {
    const fragments = await FragmentAdministrationPage.open(page);
    await fragments.edit(TENANT_ADMIN.name);

    const banner = new FragmentBanner(page);
    await expect(banner.editingAs(TENANT_ADMIN.owner)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Tenant Tools" }),
    ).toBeVisible();

    await banner.exit();
    await expectSignedInAs(page, account);
    await expect(banner.exitButton).toHaveCount(0);
    // The user's permissions are the ones from before
    const again = await FragmentAdministrationPage.open(page);
    expect(await again.fragmentNames()).toEqual([
      ADMIN.name,
      TENANT_ADMIN.name,
    ]);
  });

  test("refuses a fragment that the list doesn't offer", async ({ page }) => {
    const fragments = await FragmentAdministrationPage.open(page);
    await fragments.editUnlisted(NOT_ALLOWED.owner);

    await expect(fragments.refusal).toBeVisible();
    await expectSignedInAs(page, account);
    await expect(new FragmentBanner(page).exitButton).toHaveCount(0);
  });

  test("shows the portal's error when nothing was chosen (defect)", async ({
    page,
  }) => {
    const fragments = await FragmentAdministrationPage.open(page);
    await fragments.go();

    await expect(
      fragments.refusal,
      defect("Fragment Administration", "expect the list again, no error"),
    ).toBeVisible();
    await expectSignedInAs(page, account);
  });
});
