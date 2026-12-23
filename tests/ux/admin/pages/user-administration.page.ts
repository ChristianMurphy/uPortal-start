import { Locator, Page } from "@playwright/test";
import { clickToLoad, openPortlet } from "../../utils/ux-admin-utils";
import { PersonLookupPage } from "./person-lookup.page";

/*
 * User Administration (fname user-administration): find or create a user, and
 * the details of one with the actions on it.
 */
export class UserAdministrationPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page): Promise<UserAdministrationPage> {
    return new UserAdministrationPage(
      page,
      await openPortlet(page, "user-administration"),
    );
  }

  /** Follow one of the page's links. */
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

  get findUser(): Locator {
    return this.content.getByRole("link", { name: "Find an existing user" });
  }

  async lookUp(): Promise<PersonLookupPage> {
    await clickToLoad(this.page, this.findUser);
    return new PersonLookupPage(this.page, this.content);
  }

  async find(username: string): Promise<void> {
    const lookup = await this.lookUp();
    await lookup.search(username);
    await lookup.choose(username);
  }

  heading(name: string): Locator {
    return this.content.getByRole("heading", { name, exact: true });
  }

  text(text: string): Locator {
    return this.content.getByText(text);
  }

  // The details of a user

  /** The row of an attribute, by its display name. */
  attribute(label: string): Locator {
    return this.content
      .getByRole("row")
      .filter({ has: this.page.getByText(label, { exact: true }) });
  }

  get groups(): Locator {
    return this.content.getByRole("listitem");
  }

  async impersonate(profile: string): Promise<void> {
    await this.content.getByText("Impersonate", { exact: true }).click();
    await clickToLoad(
      this.page,
      this.content.getByRole("menuitem", { name: profile, exact: true }),
    );
  }

  async askToResetLayout(): Promise<void> {
    await this.follow("Reset User Layout");
  }

  async resetLayout(): Promise<void> {
    await this.press("Reset Layout");
  }

  async cancel(): Promise<void> {
    await this.press("Cancel");
  }

  async continue(): Promise<void> {
    await this.press("Continue");
  }

  async viewPermissions(): Promise<void> {
    await this.follow("View Permissions");
  }

  tab(name: string): Locator {
    return this.content.getByRole("tab", { name });
  }

  /** The rows of the permissions table in the open tab. */
  get permissions(): Locator {
    return this.content
      .getByRole("tabpanel")
      .getByRole("row")
      .filter({
        has: this.page.getByRole("link", { name: "Edit", exact: true }),
      });
  }

  // The form of a new user

  async create(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("link", { name: "Create a User" }),
    );
  }

  field(label: string): Locator {
    return this.content.getByLabel(label, { exact: true });
  }

  async save(): Promise<void> {
    await this.press("Save");
  }
}
