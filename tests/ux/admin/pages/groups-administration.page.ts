import { Locator, Page } from "@playwright/test";
import { clickToLoad, openPortlet } from "../../utils/ux-admin-utils";
import { EntityPickerPage } from "./entity-picker.page";

/* The first page of Groups Administration (fname groupsmanager). */
export class GroupsAdministrationPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page): Promise<GroupsAdministrationPage> {
    return new GroupsAdministrationPage(
      page,
      await openPortlet(page, "groupsmanager"),
    );
  }

  get people(): Locator {
    return this.content.getByRole("link", { name: "Groups of People" });
  }

  async pickGroup(): Promise<EntityPickerPage> {
    await clickToLoad(this.page, this.people);
    return new EntityPickerPage(this.page, this.content);
  }

  /** The portal's error, which it shows in place of the portlet. */
  get error(): Locator {
    return this.page.getByText("An error occurred loading this content.");
  }
}
