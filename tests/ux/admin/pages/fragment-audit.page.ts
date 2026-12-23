import { Locator, Page } from "@playwright/test";
import { openPortlet } from "../../utils/ux-admin-utils";

/*
 * Fragment Audit (fname fragment-audit): one card for each fragment, with its
 * name as the heading.
 */
export class FragmentAuditPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page): Promise<FragmentAuditPage> {
    // The page fetches the list once it has loaded
    const listed = page.waitForResponse(/\/api\/fragmentList/);
    const content = await openPortlet(page, "fragment-audit");
    await listed;
    return new FragmentAuditPage(page, content);
  }

  get introduction(): Locator {
    return this.content.getByText(
      "The following DLM fragments are currently active in the portal",
    );
  }

  get names(): Locator {
    return this.content.getByRole("heading", { level: 2 });
  }

  fragment(name: string): FragmentCard {
    return new FragmentCard(
      this.content.locator(".card").filter({
        has: this.page.getByRole("heading", { name, exact: true }),
        hasNot: this.page.locator(".card"),
      }),
    );
  }
}

export class FragmentCard {
  constructor(readonly card: Locator) {}

  /** The audience's rules, one for each entry. */
  get audience(): Locator {
    return this.card.getByRole("list").nth(0).getByRole("listitem");
  }

  /** The titles of the portlets in the fragment's layout. */
  get portlets(): Locator {
    return this.card.getByRole("list").nth(1).getByRole("listitem");
  }
}
