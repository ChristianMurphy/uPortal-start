import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import {
  Account,
  exportedAccount,
  grantPortlet,
  grantUsersPermission,
  importLocalAccount,
} from "../utils/local-account-utils";
import { UserAdministrationPage } from "./pages/user-administration.page";

/*
 * What the admin page of User Administration does that the portlet didn't, or
 * did in another way: the form of a new user checks the name, any Unicode text
 * is kept, the page works without JavaScript, and each step checks its own
 * permission. user-administration.spec.ts and user-details.spec.ts describe
 * what the page has in common with the portlet.
 */

const PAGE = `${config.url}admin/user-administration`;

const userUrl = (step: string, username: string): string =>
  `${PAGE}/user${step}?${new URLSearchParams({ username }).toString()}`;

test.describe("User Administration as an admin page", () => {
  test.describe.configure({ timeout: 90_000 });

  let admin: APIRequestContext;
  let account: Account;

  test.beforeEach(async ({ playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    account = await importLocalAccount(admin, "userpage", "Pia");
  });

  test.afterEach(async () => {
    await admin.dispose();
  });

  test("the portlet's addresses lead to the page", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    for (const path of [
      "p/user-administration",
      "p/user-administration/max/render.uP?pP_execution=e1s1&pP__eventId=createUser",
    ]) {
      await page.goto(`${config.url}${path}`);
      await expect(page).toHaveURL(PAGE);
    }
  });

  test("a new user needs a name", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const users = await UserAdministrationPage.open(page);
    await users.create();
    for (const blank of ["", " ", "\u00A0"]) {
      await users.field("Username").fill(blank);
      await users.save();
      await expect(users.text("Please enter a username")).toBeVisible();
      await expect(users.field("Username")).toBeFocused();
    }
  });

  test("keeps any Unicode text", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const username = `Zoë 李 ${account.username}`;
    const department = "Bibliothèque Ñandú 図書館 😀 <b>&amp;";
    const users = await UserAdministrationPage.open(page);
    await users.create();
    await users.field("Username").fill(username);
    await users.field("Department").fill(department);
    await users.save();
    await expect(
      users.text(`The account ${username} was created.`),
    ).toBeVisible();

    const stored = await exportedAccount(admin, encodeURIComponent(username));
    expect(stored).toContain("Bibliothèque Ñandú 図書館 😀 &lt;b&gt;&amp;amp;");

    // An account that the directory knows already opens after a change
    await page.goto(userUrl("/edit", account.username));
    await users.field("Department").fill(department);
    await users.save();
    await expect(users.heading(account.username)).toBeVisible();
    await page.goto(userUrl("/edit", account.username));
    await expect(users.field("Department")).toHaveValue(department);
  });

  test("answers 404 for an unknown user", async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
    const response = await page.goto(userUrl("", `${account.username}-x`));
    expect(response?.status()).toBe(404);
  });

  test("a user who may only open the page can only look", async ({ page }) => {
    const helper = await importLocalAccount(admin, "userhelp", "Hedy");
    await grantPortlet(admin, helper.username, "user-administration");
    await loginViaUrl(page, helper);
    const users = await UserAdministrationPage.open(page);
    await users.find(account.username);
    await expect(users.heading(account.username)).toBeVisible();
    await expect(users.actions).toHaveCount(0);

    // Requests that the page doesn't offer to this user
    const before = await exportedAccount(admin, account.username);
    await page.goto(`${PAGE}/new`);
    const token = await page
      .locator(".up-admin-page input[name=_csrf]")
      .inputValue();
    for (const step of ["/edit", "/delete", "/layout", "/permissions"]) {
      const response = await page.request.get<unknown>(
        userUrl(step, account.username),
      );
      expect(response.status(), `GET ${step}`).toBe(403);
    }
    for (const step of ["/edit", "/delete", "/layout", "/impersonate"]) {
      const response = await page.request.post<unknown>(
        userUrl(step, account.username),
        { form: { _csrf: token } },
      );
      expect(response.status(), `POST ${step}`).toBe(403);
    }
    const username = `${helper.username}-new`;
    const response = await page.request.post<unknown>(`${PAGE}/new`, {
      form: { _csrf: token, username },
    });
    expect(response.status()).toBe(403);
    expect(await exportedAccount(admin, account.username)).toEqual(before);
  });

  test("offers the attributes that the user may edit", async ({ page }) => {
    const helper = await importLocalAccount(admin, "useredit", "Edda");
    await grantPortlet(admin, helper.username, "user-administration");
    await grantUsersPermission(admin, helper.username, "EDIT_USER", [
      account.username,
    ]);
    await grantUsersPermission(admin, helper.username, "EDIT_USER_ATTRIBUTE", [
      "department",
    ]);
    await loginViaUrl(page, helper);
    const users = await UserAdministrationPage.open(page);
    await page.goto(userUrl("/edit", account.username));
    await expect(users.field("Department")).toBeVisible();
    await expect(users.field("Email")).toHaveCount(0);

    const token = await page
      .locator(".up-admin-page input[name=_csrf]")
      .inputValue();
    const response = await page.request.post<unknown>(
      userUrl("/edit", account.username),
      { form: { _csrf: token, "attribute.mail": "changed@example.org" } },
    );
    expect(response.status()).toBe(403);
    expect(await exportedAccount(admin, account.username)).toContain(
      `${account.username}@example.org`,
    );
  });

  test("a new password works for the next sign-in", async ({
    page,
    playwright,
  }) => {
    await loginViaUrl(page, config.users.admin);
    const users = await UserAdministrationPage.open(page);
    await page.goto(userUrl("/edit", account.username));
    const password = `Pw-${Date.now()}`;
    await users.field("Password").fill(password);
    await users.field("Confirm Password").fill(password);
    await users.save();
    await expect(users.heading(account.username)).toBeVisible();
    const user = await playwright.request.newContext();
    await loginViaApi(user, { ...account, password });
    await user.dispose();
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("finds, changes and deletes a user", async ({ page }) => {
      const { username, password } = config.users.admin;
      await page.goto(
        `${config.url}Login?userName=${username}&password=${password}`,
      );
      await page.goto(`${PAGE}/find`);
      const content = page.locator(".up-admin-page");
      const button = (name: string) =>
        content.getByRole("button", { name, exact: true });
      const link = (name: string) =>
        content.getByRole("link", { name, exact: true });
      await content.getByRole("searchbox").fill(account.username);
      await button("Search").click();
      await link(account.displayName).click();
      await link("Edit").click();
      await content.getByLabel("Department").fill("Archive");
      await button("Save").click();
      await expect(content.getByRole("status")).toContainText("was saved");
      expect(await exportedAccount(admin, account.username)).toContain(
        "<value>Archive</value>",
      );
      await link("Delete").click();
      await button("Remove").click();
      await expect(content.getByRole("status")).toContainText(
        `The account ${account.username} was deleted.`,
      );
      expect(await exportedAccount(admin, account.username)).not.toContain(
        "<password>",
      );
    });
  });
});
