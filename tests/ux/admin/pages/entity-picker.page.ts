import { Locator, Page } from "@playwright/test";
import { clickToLoad } from "../../utils/ux-admin-utils";

/*
 * The picker of people, groups, categories and portlets that other tools open
 * (the entity-selector Web Flow, or the entity selector of an admin page).
 * `content` is the content area of the tool.
 */
export class EntityPickerPage {
  constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  /** The names in "Your Selections", without the buttons below them. */
  get selections(): Locator {
    // A choice is a link in the flow. On an admin page it has a Remove button.
    return this.content.locator(
      ".selection-basket li > a, .selection-basket li > span",
    );
  }

  heading(name: string): Locator {
    return this.content.getByRole("heading", { name });
  }

  /** The row of a member of the group or category that is being browsed. */
  member(name: string): Locator {
    return this.content.getByRole("row").filter({
      has: this.page.getByRole("link", { name, exact: true }),
    });
  }

  async addMember(name: string): Promise<void> {
    await this.member(name)
      .getByRole("button", { name: "Add to Selection" })
      .click();
  }

  async removeMember(name: string): Promise<void> {
    await this.member(name)
      .getByRole("button", { name: "Remove from Selection" })
      .click();
  }

  async browse(name: string): Promise<void> {
    await this.member(name).getByRole("link", { name, exact: true }).click();
  }

  async search(terms: string): Promise<void> {
    await this.content
      .getByRole("searchbox", { name: "Enter a Name" })
      .fill(terms);
    await this.content.getByRole("button", { name: "Go", exact: true }).click();
  }

  result(name: string): Locator {
    return this.content
      .locator(".search-list")
      .getByText(name, { exact: true })
      .and(this.content.locator("a, td > span"));
  }

  /** "Nothing Selected" while the list of choices is empty. */
  get nothingSelected(): Locator {
    return this.content
      .locator(".selection-basket")
      .getByText("Nothing Selected");
  }

  get noResults(): Locator {
    return this.content.getByText("No members", { exact: false }).first();
  }

  /** A click on a name in "Your Selections" takes it out. */
  async takeOut(name: string): Promise<void> {
    await this.content
      .locator(".selection-basket")
      .getByRole("link", { name, exact: true })
      .click();
  }

  /** Leave with a button such as Save, Next, Back or Cancel. */
  async leave(button: string): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: button, exact: true }),
    );
  }
}
