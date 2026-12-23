import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import {
  Account,
  exportedAccount,
  grantPortlet,
  importLocalAccount,
} from "../utils/local-account-utils";
import { AttributeSwapperPage } from "./pages/attribute-swapper.page";

/*
 * What Attribute Swapper does today (the attribute-swapper Web Flow with the
 * person-lookup subflow): an administrator tries the portal with other values
 * of their own attributes. ADR 0012 in uPortal maps it to a server-rendered
 * admin page.
 *
 * The new values last until "Reset Attributes" or the end of the session. The
 * account itself keeps its values, and so does another session of the same
 * user.
 *
 * Each test imports two accounts, one that opens the tool and one whose
 * values are copied. Attributes without a display name of their own appear
 * under their technical name.
 */
const FIRST_NAME = "givenName";
const DISPLAY_NAME = "displayName";
const DEPARTMENT = "department";

async function expectSignedInAs(page: Page, name: string): Promise<void> {
  await expect(page.getByText(`You are signed in as ${name}`)).toBeVisible();
}

test.describe("Attribute Swapper", () => {
  test.describe.configure({ timeout: 60_000 });

  let admin: APIRequestContext;
  let account: Account;
  let other: Account;

  test.beforeEach(async ({ page, playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    account = await importLocalAccount(admin, "swapper", "Sven", {
      department: "Stored Department",
    });
    other = await importLocalAccount(admin, "swapped", "Oda", {
      department: "Other Department",
    });
    await grantPortlet(admin, account.username, "AttributeSwapper");
    await loginViaUrl(page, account);
  });

  test.afterEach(async () => {
    await admin.dispose();
  });

  test("shows each attribute's stored and current value", async ({ page }) => {
    const swapper = await AttributeSwapperPage.open(page);
    await expect(swapper.original(DEPARTMENT)).toHaveText("Stored Department");
    await expect(swapper.current(DEPARTMENT)).toHaveValue("Stored Department");
    await expect(swapper.original(FIRST_NAME)).toHaveText("Sven");
    await expect(swapper.current(FIRST_NAME)).toHaveValue("Sven");
    // An attribute that the account doesn't have
    await expect(swapper.original("telephoneNumber")).toHaveText("");
    await expect(swapper.current("telephoneNumber")).toHaveValue("");
  });

  test("changes attributes for the session and resets them", async ({
    browser,
    page,
  }) => {
    const stored = await exportedAccount(admin, account.username);
    const swapper = await AttributeSwapperPage.open(page);
    await swapper.current(DEPARTMENT).fill("Tried Department");
    await swapper.current(DISPLAY_NAME).fill("Sigrid Swapped");
    await swapper.update();

    await expect(swapper.current(DEPARTMENT)).toHaveValue("Tried Department");
    await expect(swapper.original(DEPARTMENT)).toHaveText("Stored Department");
    await expect(swapper.current(FIRST_NAME)).toHaveValue("Sven");
    await expectSignedInAs(page, "Sigrid Swapped");

    // Neither the account nor another session has the new values
    expect(await exportedAccount(admin, account.username)).toEqual(stored);
    const context = await browser.newContext();
    const elsewhere = await context.newPage();
    await loginViaUrl(elsewhere, account);
    await expectSignedInAs(elsewhere, account.displayName);
    await context.close();

    await swapper.reset();
    await expect(swapper.current(DEPARTMENT)).toHaveValue("Stored Department");
    await expect(swapper.current(DISPLAY_NAME)).toHaveValue(
      account.displayName,
    );
    await expectSignedInAs(page, account.displayName);
  });

  test("copies the marked values of another person", async ({ page }) => {
    const swapper = await AttributeSwapperPage.open(page);
    const lookup = await swapper.lookUpPerson();
    await lookup.search(other.username);
    await lookup.choose(other.username);

    await expect(swapper.columnOf(other.username)).toBeVisible();
    await expect(swapper.otherValue(DEPARTMENT)).toHaveText("Other Department");
    await expect(swapper.otherValue(FIRST_NAME)).toHaveText("Oda");
    // Nothing is copied before the update
    await expect(swapper.current(DEPARTMENT)).toHaveValue("Stored Department");

    await swapper.copy(DEPARTMENT);
    await swapper.update();
    await expect(swapper.current(DEPARTMENT)).toHaveValue("Other Department");
    await expect(swapper.original(DEPARTMENT)).toHaveText("Stored Department");
    await expect(swapper.current(FIRST_NAME)).toHaveValue("Sven");

    // The reset drops the other person's column too
    await swapper.reset();
    await expect(swapper.current(DEPARTMENT)).toHaveValue("Stored Department");
    await expect(swapper.columnOf(other.username)).toHaveCount(0);
  });

  test("returns from a cancelled search without another person", async ({
    page,
  }) => {
    const swapper = await AttributeSwapperPage.open(page);
    const lookup = await swapper.lookUpPerson();
    await expect(lookup.heading).toBeVisible();
    await lookup.cancel();

    await expect(swapper.current(DEPARTMENT)).toHaveValue("Stored Department");
    await expect(swapper.columnOf(other.username)).toHaveCount(0);
  });
});
