import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import {
  Account,
  grantUsersPermission,
  importLocalAccount,
} from "../utils/local-account-utils";
import { PermissionsManagerPage } from "./pages/permissions-manager.page";

/*
 * The paths of Permissions Administration that permissions-manager.spec.ts
 * leaves out: denying a permission and taking the decision back, and asking
 * whether someone has a permission . The
 * tool is an admin page of uPortal.
 *
 * Every assignment is for an account that the test imports, so it changes
 * nothing for the users of other specs.
 */
const OWNER = "Error Channel";
const PERMISSION = "View";
const TARGET = "Stack Trace";

interface Assignment {
  principalName: string;
  permissionType: string;
  targetName: string;
}

test.describe("Permissions Administration: decisions and lookup", () => {
  test.describe.configure({ timeout: 90_000 });

  let admin: APIRequestContext;
  let account: Account;

  /** What is stored for the account on the permission. */
  async function stored(
    permission = "owner=UP_ERROR_CHAN&activity=VIEW",
  ): Promise<string[]> {
    const response = await admin.get<{ permissionsList: Assignment[] }>(
      `${config.url}api/permissionAssignments?${permission}`,
    );
    expect(response.status()).toBe(200);
    const { permissionsList } = await response.json();
    return permissionsList
      .filter(({ principalName }) => principalName === account.displayName)
      .map(
        ({ permissionType, targetName }) => `${permissionType} ${targetName}`,
      );
  }

  test.beforeEach(async ({ page, playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    account = await importLocalAccount(admin, "permission", "Pia");
    await loginViaUrl(page, config.users.admin);
  });

  test.afterEach(async () => {
    await admin.dispose();
  });

  test("denies a permission and takes the decision back", async ({ page }) => {
    let permissions = await PermissionsManagerPage.open(page);
    await permissions.openPermission(OWNER, PERMISSION);
    await permissions.addAssignment();
    await permissions.chooseTarget(TARGET);
    await permissions.choosePrincipal(account.username, account.displayName);
    await expect(permissions.decided(account.displayName)).toHaveText(
      /^Inherit/,
    );
    await permissions.decide(account.displayName, "DENY");
    await expect(permissions.decided(account.displayName)).toHaveText("Deny");
    expect(await stored()).toEqual([`DENY ${TARGET}`]);

    permissions = await PermissionsManagerPage.open(page);
    await permissions.openPermission(OWNER, PERMISSION);
    const row = permissions.assignment(account.displayName);
    await expect(row).toContainText("Deny");
    await expect(row).toContainText(TARGET);

    await permissions.addAssignment();
    await permissions.chooseTarget(TARGET);
    await expect(permissions.decided(account.displayName)).toHaveText("Deny");
    await permissions.decide(account.displayName, "INHERIT");
    expect(await stored()).toEqual([]);
  });

  test("grants a permission on a group and on a portlet", async ({ page }) => {
    const targets = [
      {
        owner: "Users",
        permission: "Impersonate users",
        api: "owner=UP_USERS&activity=IMPERSONATE",
        target: "Faculty",
      },
      {
        owner: "uPortal System",
        permission: "Favorite",
        api: "owner=UP_SYSTEM&activity=FAVORITE",
        target: "Snooper",
      },
    ];
    for (const { owner, permission, api, target } of targets) {
      const permissions = await PermissionsManagerPage.open(page);
      await permissions.openPermission(owner, permission);
      await permissions.addAssignment();
      await permissions.chooseTarget(target);
      await permissions.choosePrincipal(account.username, account.displayName);
      await permissions.decide(account.displayName, "GRANT");
      expect(await stored(api)).toEqual([`GRANT ${target}`]);
    }
  });

  test("shows what someone may do", async ({ page }) => {
    await grantUsersPermission(admin, account.username, "IMPERSONATE", [
      config.users.student.username,
    ]);
    const permissions = await PermissionsManagerPage.open(page);
    await permissions.lookUp(
      account.username,
      account.displayName,
      "Impersonate users",
    );
    await expect(
      permissions.lookupHeading("Impersonate users", account.displayName),
    ).toBeVisible();
    const row = permissions.assignment("Impersonate users");
    await expect(row).toContainText("Users");
    await expect(row).toContainText(config.users.student.displayName);
  });
});
