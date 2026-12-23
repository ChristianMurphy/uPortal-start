import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import {
  deletePortlet,
  publishPortlet,
  TEXT_PORTLET,
  uniqueFname,
} from "../utils/published-portlets";
import { TranslatorPage } from "./pages/translator.page";

/*
 * What the Translator does today (TranslatorPortletController, and
 * modern-translator.js in the browser): it lists the portlets or the stored
 * messages, and opens a form with the text in the chosen language. ADR 0012 in
 * uPortal maps it to a server-rendered admin page.
 *
 * Each test publishes a portlet of its own to translate. The message that one
 * test adds has a code that nothing uses, and it stays in the database.
 */
test.describe("Translator", () => {
  let admin: APIRequestContext;
  let portlet: { fname: string; title: string; description: string };

  test.beforeEach(async ({ page, playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    const fname = uniqueFname("translate");
    portlet = {
      fname,
      title: `Title of ${fname}`,
      description: `Description of ${fname}`,
    };
    await publishPortlet(admin, { ...portlet, ...TEXT_PORTLET });
    await loginViaUrl(page, config.users.admin);
  });

  test.afterEach(async () => {
    await deletePortlet(admin, portlet.fname);
    await admin.dispose();
  });

  test("offers the portal's languages and every portlet", async ({ page }) => {
    const translator = await TranslatorPage.open(page);
    await expect(translator.kind.getByRole("option")).toHaveText([
      "Portlet",
      "Message",
    ]);
    for (const name of ["English", "French", "Spanish"]) {
      await expect(
        translator.language.getByRole("option", { name, exact: true }),
      ).toHaveCount(1);
    }
    await expect(translator.entry("Calendar")).toBeVisible();
    await expect(translator.entry(portlet.title)).toBeVisible();
    await expect(translator.submit).toHaveCount(0);
  });

  test("shows a portlet's texts, the original where none is translated", async ({
    page,
  }) => {
    const translator = await TranslatorPage.open(page);
    await translator.language.selectOption({ label: "French" });
    await translator.entry(portlet.title).click();

    await expect(translator.heading).toHaveText(
      `Translating portlet definition: ${portlet.title}`,
    );
    await expect(translator.original("Title")).toContainText(portlet.title);
    await expect(translator.original("Name")).toContainText(portlet.title);
    await expect(translator.original("Description")).toContainText(
      portlet.description,
    );
    await expect(translator.translation("Title")).toHaveValue(portlet.title);
    await expect(translator.translation("Name")).toHaveValue(portlet.title);
    await expect(translator.translation("Description")).toHaveValue(
      portlet.description,
    );
  });

  test("saves a portlet's translation", async ({ page }) => {
    let translator = await TranslatorPage.open(page);
    await translator.language.selectOption({ label: "French" });
    await translator.entry(portlet.title).click();
    await expect(translator.translation("Title")).toHaveValue(portlet.title);
    await translator.translation("Title").fill("Titre traduit");
    await translator.submit.click();
    await expect(translator.saved).toBeVisible();

    translator = await TranslatorPage.open(page);
    await translator.language.selectOption({ label: "French" });
    await translator.entry(portlet.title).click();
    await expect(translator.translation("Title")).toHaveValue("Titre traduit");
    // Another language still has the original
    await translator.language.selectOption({ label: "Spanish" });
    await expect(translator.translation("Title")).toHaveValue(portlet.title);
  });

  test("saves a new message, but not a blank one", async ({ page }) => {
    const code = `${portlet.fname}.message`;
    let translator = await TranslatorPage.open(page);
    await translator.language.selectOption({ label: "French" });
    await translator.kind.selectOption({ label: "Message" });
    await translator.addMessage.click();
    await expect(translator.heading).toHaveText("Translating message:");
    await expect(translator.translation("Code")).toHaveValue("");
    await translator.translation("Code").fill(code);
    await translator.translation("Value").fill(" ");
    await translator.submit.click();
    await expect(translator.incomplete).toBeVisible();

    await translator.translation("Value").fill("Valeur");
    await translator.submit.click();
    await expect(translator.saved).toBeVisible();

    translator = await TranslatorPage.open(page);
    await translator.language.selectOption({ label: "French" });
    await translator.kind.selectOption({ label: "Message" });
    await translator.entry(code).click();
    await expect(translator.translation("Value")).toHaveValue("Valeur");
  });
});
