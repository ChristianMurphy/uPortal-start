import { Locator, Page } from "@playwright/test";
import {
  clickToLoad,
  openPortlet,
  selectEntityBySearch,
} from "../../utils/ux-admin-utils";

export type Decision = "GRANT" | "DENY" | "INHERIT";

/*
 * Permissions Administration (fname permissionsmanager): who has what, by the
 * permission or by the person, and the form that changes it.
 */
export class PermissionsManagerPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page): Promise<PermissionsManagerPage> {
    return new PermissionsManagerPage(
      page,
      await openPortlet(page, "permissionsmanager"),
    );
  }

  private async follow(name: string): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("link", { name, exact: true }),
    );
  }

  private async press(name: string): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name, exact: true }),
    );
  }

  /** Open the assignments of a permission, such as View of Error Channel. */
  async openPermission(owner: string, permission: string): Promise<void> {
    await this.follow(owner);
    await this.follow(permission);
  }

  /** The table's rows that name the person or group. */
  assignment(principal: string): Locator {
    return this.content.getByRole("row").filter({ hasText: principal });
  }

  async addAssignment(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("link", { name: "Add an Assignment" }),
    );
  }

  /** Type into a field that suggests values, and take the one with the name. */
  private async suggest(
    field: Locator,
    typed: string,
    name: string,
  ): Promise<void> {
    await field.clear();
    await field.pressSequentially(typed);
    // The page can have another link with the same name
    await this.content
      .locator(".up-autocomplete-matches")
      .getByRole("link", { name, exact: true })
      .click();
  }

  async chooseTarget(name: string): Promise<void> {
    await this.suggest(
      this.content.locator("input[name='targetDisplayName']"),
      name.split(" ")[0],
      name,
    );
    await this.press("Submit");
  }

  async choosePrincipal(username: string, displayName: string): Promise<void> {
    await this.follow("Choose Principals");
    await selectEntityBySearch(this.content, username, displayName);
    await this.press("Submit");
  }

  /**
   * The select with the decision for the person or group. The list is a tree of
   * groups with their members, so the last match is the innermost.
   */
  decision(displayName: string): Locator {
    return this.content
      .getByRole("listitem")
      .filter({ hasText: displayName })
      .last()
      .getByRole("combobox")
      .first();
  }

  /** Decide, and wait until the portal has stored it. */
  async decide(displayName: string, decision: Decision): Promise<void> {
    const stored = this.page.waitForResponse(/\/api\/updatePermission/);
    await this.decision(displayName).selectOption(decision);
    await stored;
  }

  /** Ask whether the person or group has the permission. */
  async lookUp(
    username: string,
    displayName: string,
    permission: string,
  ): Promise<void> {
    await this.suggest(
      this.content.getByRole("textbox", { name: "User or Group" }),
      username,
      displayName,
    );
    await this.suggest(
      this.content.getByRole("textbox", { name: "Permission Name" }),
      permission,
      permission,
    );
    await this.press("Show me");
  }

  lookupHeading(permission: string, displayName: string): Locator {
    return this.content.getByRole("heading", {
      name: `${permission} permissions assigned to ${displayName}`,
    });
  }

  /**
   * Show the end of the list, which is in the order of the permissions' owners:
   * turn the order round, with 50 rows on the page.
   */
  async showLastOwners(): Promise<void> {
    await this.content
      .getByRole("combobox", { name: "per page" })
      .selectOption("50");
    await this.content.getByRole("columnheader", { name: /^Owner/ }).click();
  }
}
