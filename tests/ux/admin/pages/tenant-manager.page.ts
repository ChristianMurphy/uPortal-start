import { Locator, Page } from "@playwright/test";
import { clickToLoad, openPortlet } from "../../utils/ux-admin-utils";

/*
 * Tenant Manager (fname tenant-manager): the list of tenants, the forms that
 * add and change one, and the report that follows each change.
 */
export class TenantManagerPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page): Promise<TenantManagerPage> {
    return new TenantManagerPage(
      page,
      await openPortlet(page, "tenant-manager"),
    );
  }

  /** The tenant's row in the list. */
  tenant(name: string): Locator {
    return this.content.getByRole("row").filter({
      has: this.page.getByRole("link", { name, exact: true }),
    });
  }

  async add(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("link", { name: "Add a Tenant" }),
    );
  }

  async openDetails(name: string): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("link", { name, exact: true }),
    );
  }

  /** Press Remove and answer the question that follows. */
  async remove(name: string, answer: "accept" | "dismiss"): Promise<string> {
    let question = "";
    this.page.once("dialog", (dialog) => {
      question = dialog.message();
      void (answer === "accept" ? dialog.accept() : dialog.dismiss());
    });
    const remove = this.tenant(name).getByText("Remove", { exact: true });
    await (answer === "accept"
      ? clickToLoad(this.page, remove)
      : remove.click());
    return question;
  }

  // The form of a new tenant, and the details of an existing one

  get heading(): Locator {
    return this.content.getByRole("heading", { level: 2 });
  }

  field(label: string): Locator {
    return this.content.getByRole("textbox", { name: label, exact: true });
  }

  /** The message below a field whose value isn't accepted. */
  problem(text: string): Locator {
    return this.content.getByText(text, { exact: true });
  }

  /** The optional step that mails the tenant's administrator a password. */
  get resetPassword(): Locator {
    return this.content.getByRole("checkbox", {
      name: "Reset Tenant Admin Password",
    });
  }

  async submit(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: "Submit", exact: true }),
    );
  }

  /** Save the details and confirm the question that follows. */
  async update(): Promise<void> {
    this.page.once("dialog", (dialog) => {
      void dialog.accept();
    });
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: "Update Attributes" }),
    );
  }

  async cancel(): Promise<void> {
    await clickToLoad(
      this.page,
      // A link when adding a tenant, and a link with the role of a button in
      // its details
      this.content
        .getByRole("link", { name: "Cancel", exact: true })
        .or(this.content.getByRole("button", { name: "Cancel", exact: true })),
    );
  }

  // The report

  message(text: string): Locator {
    return this.content.getByText(text);
  }

  /** The result of each step: SUCCESS, FAIL or ABORT. */
  get results(): Locator {
    return this.content.getByText(/^(SUCCESS|FAIL|ABORT|IGNORE)$/);
  }

  async done(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: "Done", exact: true }),
    );
  }
}
