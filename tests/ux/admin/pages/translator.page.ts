import { Locator, Page } from "@playwright/test";
import { openPortlet } from "../../utils/ux-admin-utils";

/*
 * Translator (fname translator): two selects for what to translate and into
 * which language, a button for each portlet or message, and a form.
 */
export class TranslatorPage {
  private constructor(private readonly content: Locator) {}

  static async open(page: Page): Promise<TranslatorPage> {
    return new TranslatorPage(await openPortlet(page, "translator"));
  }

  get kind(): Locator {
    return this.content.getByRole("combobox", { name: "Portlet or Message" });
  }

  get language(): Locator {
    return this.content.getByRole("combobox", { name: "Language" });
  }

  /** The button that opens the form of a portlet or a message. */
  entry(name: string): Locator {
    return this.content.getByRole("button", { name, exact: true });
  }

  get heading(): Locator {
    return this.content.getByRole("heading", { level: 3 });
  }

  /** The original text of a field, above the translation. */
  original(field: string): Locator {
    return this.content.getByRole("group", { name: field, exact: true });
  }

  translation(field: string): Locator {
    return this.content.getByRole("textbox", { name: field, exact: true });
  }

  get addMessage(): Locator {
    return this.content.getByRole("button", { name: "Add Message" });
  }

  get submit(): Locator {
    return this.content.getByRole("button", { name: "Submit", exact: true });
  }

  /** What the page says after a message without a code or a value. */
  get incomplete(): Locator {
    return this.content.getByText("Enter a code and a value.");
  }

  get saved(): Locator {
    return this.content.getByText(/has been succes?sfully saved/i);
  }
}
