import { Locator, Page } from "@playwright/test";
import { config } from "../../../general-config";
import {
  clickToLoad,
  openPortlet,
  portletContent,
} from "../../utils/ux-admin-utils";
import { waitForPortalRequestsToSettle } from "../../utils/ux-general-utils";

/* The form that configures a portlet of the Dynamic Respondr Skin type. */
export class DynamicSkinConfigPage {
  private constructor(
    private readonly page: Page,
    private readonly content: Locator,
  ) {}

  static async open(page: Page, fname: string): Promise<DynamicSkinConfigPage> {
    await waitForPortalRequestsToSettle(page);
    await page.goto(`${config.url}p/${fname}/max/render.uP?pCm=config`);
    return new DynamicSkinConfigPage(page, portletContent(page, fname));
  }

  // The form is on the page twice, and all labels belong to the fields of the
  // first copy, so the fields of the portlet's own copy have no labels.
  private field(name: string): Locator {
    return this.content.locator(`[name="PREF${name}"]`);
  }

  get enabled(): Locator {
    return this.field("dynamicSkinEnabled");
  }

  get skin(): Locator {
    return this.field("dynamicSkinName");
  }

  /** One of the six colors. The first is the primary one, the third the links. */
  color(number: number): Locator {
    return this.field(`color${number}`);
  }

  /** Every copy of the form on the page. */
  get copies(): Locator {
    return this.page.locator('form:has([name="PREFdynamicSkinName"])');
  }

  async save(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: "Save" }),
    );
  }

  async cancel(): Promise<void> {
    await clickToLoad(
      this.page,
      this.content.getByRole("button", { name: "Cancel" }),
    );
  }
}

/**
 * The skins' style sheets that a page with the portlet loads, by address. The
 * portlet adds its own to the page's head.
 */
export async function skinStyles(
  page: Page,
  fname: string,
): Promise<Map<string, string>> {
  await openPortlet(page, fname);
  const addresses = await page
    .locator("head link[rel='stylesheet'][href*='/skins/respondr/']")
    .evaluateAll((links: HTMLLinkElement[]) => links.map((link) => link.href));
  const styles = new Map<string, string>();
  for (const [index, address] of addresses.entries()) {
    const response = await page.request.get<unknown>(address);
    if (response.ok())
      styles.set(`${index}: ${address}`, await response.text());
  }
  return styles;
}
