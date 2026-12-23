import { Locator, Page } from "@playwright/test";
import { clickToLoad } from "../../utils/ux-admin-utils";

/*
 * The picker of people, groups, categories and portlets that other tools open
 * (the entity-selector Web Flow). `content` is the content area of the tool.
 */
export class EntityPickerPage {
  constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  /** The names in "Your Selections", without the buttons below them. */
  get selections(): Locator {
    return this.content.locator(".selection-basket").getByRole("listitem");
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
      .getByRole("link", { name, exact: true });
  }

  get noResults(): Locator {
    return this.content.getByText("No members", { exact: false });
  }

  /** A click on a name in "Your Selections" takes it out. */
  async takeOut(name: string): Promise<void> {
    await this.selections.getByRole("link", { name, exact: true }).click();
  }

  /** Leave with a button such as Save, Next, Back or Cancel. */
  async leave(button: string): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: button, exact: true }),
    );
  }
}
