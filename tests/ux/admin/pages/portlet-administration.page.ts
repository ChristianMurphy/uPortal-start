import { expect, Locator, Page } from "@playwright/test";
import { clickToLoad, openPortlet } from "../../utils/ux-admin-utils";
import { EntityPickerPage } from "./entity-picker.page";

/*
 * Portlet Administration (fname portlet-admin): the registry of portlets, the
 * form of one, and the question before a removal.
 */
export class PortletAdministrationPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page): Promise<PortletAdministrationPage> {
    return new PortletAdministrationPage(
      page,
      await openPortlet(page, "portlet-admin"),
    );
  }

  private async press(name: string): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name, exact: true }),
    );
  }

  get registry(): Locator {
    return this.content.getByRole("heading", { name: "Portlet Registry" });
  }

  /** The portlet's row, once the list is filtered by its title. */
  portlet(title: string): Locator {
    return this.content.getByRole("row").filter({
      has: this.page.getByRole("cell", { name: title, exact: true }),
    });
  }

  private async follow(title: string, link: string): Promise<void> {
    await this.content.getByLabel("Search").pressSequentially(title);
    await clickToLoad(
      this.page,
      this.portlet(title).getByRole("link", { name: link }),
    );
  }

  async search(title: string): Promise<void> {
    await this.content.getByLabel("Search").pressSequentially(title);
  }

  async edit(title: string): Promise<void> {
    await this.follow(title, "Edit");
  }

  async askToRemove(title: string): Promise<void> {
    await this.follow(title, "Delete");
  }

  /** Remove the portlet, with its ratings and permissions. */
  async remove(title: string): Promise<void> {
    await this.askToRemove(title);
    await this.press("Remove Portlet");
    await expect(this.text(`Portlet ${title} has been removed.`)).toBeVisible();
  }

  text(text: string): Locator {
    return this.content.getByText(text);
  }

  // The form of a portlet

  field(label: string): Locator {
    return this.content.getByLabel(label, { exact: true });
  }

  /** The radio button of a state such as Maintenance. */
  state(name: string): Locator {
    return this.content.getByRole("radio", { name, exact: true });
  }

  async editPrincipals(): Promise<EntityPickerPage> {
    return this.pick("Edit Principals");
  }

  async editCategories(): Promise<EntityPickerPage> {
    return this.pick("Edit Categories");
  }

  private async pick(button: string): Promise<EntityPickerPage> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: button }),
    );
    return new EntityPickerPage(this.page, this.content);
  }

  async save(): Promise<void> {
    await this.press("Save");
  }

  async saveAndConfigure(): Promise<void> {
    await this.press("Save and Configure");
  }

  async cancel(): Promise<void> {
    await this.press("Cancel");
  }
}
