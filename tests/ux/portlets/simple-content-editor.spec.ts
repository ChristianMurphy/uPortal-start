import {
  test,
  expect,
  APIRequestContext,
  Locator,
  Page,
  Route,
} from "@playwright/test";
import { loginViaApi, loginViaUrl } from "../utils/ux-general-utils";
import { config } from "../../general-config";
import {
  deletePortlet,
  publishPortlet,
  uniqueFname,
} from "../utils/published-portlets";

/*
 * The HTML editor (up-html-editor) in Simple Content's configuration page, up
 * to the stored content: whatever the editor's buttons write is still there
 * after a save. The editor's own tests are in uPortal-webcomponents.
 */

const MANIFEST = "**/webcomponents/manifest.json";
const MODULE = "**/webcomponents/assets/up-html-editor-*.js";
const MAP = "/SimpleContentPortlet/content/1/map.png";

const editor = (page: Page): Locator => page.locator("up-html-editor").first();
const text = (page: Page): Locator => editor(page).locator(".ProseMirror");
const box = (page: Page): Locator =>
  page.locator("textarea[id$='content']").first();
const save = (page: Page): Locator =>
  page.getByRole("button", { name: "Save changes" }).first();
const tool = (page: Page, name: string): Locator =>
  editor(page).locator(`[data-tool="${name}"]`);

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function saveChanges(page: Page): Promise<void> {
  await save(page).click();
  // The portlet leaves its configuration page after a save
  await expect(save(page)).toHaveCount(0);
}

/** Selects the first element's content, which is one word. */
async function selectWord(page: Page, selector: string): Promise<void> {
  await text(page).locator(selector).first().dblclick();
}

async function fillDialog(
  page: Page,
  values: Record<string, string>,
): Promise<void> {
  for (const [label, value] of Object.entries(values)) {
    await editor(page)
      .locator("form input")
      .and(editor(page).getByLabel(label, { exact: true }))
      .fill(value);
  }
  await editor(page).getByRole("button", { name: "Apply" }).click();
}

/** Resolves when the page says that it keeps the plain text box. */
const givenUp = (page: Page): Promise<unknown> =>
  page.waitForEvent("console", {
    predicate: (message) => message.text().includes("plain text box"),
  });

const manifestOf =
  (file: unknown) =>
  (route: Route): Promise<void> =>
    route.fulfill({
      json: { entry: { name: "up-html-editor", isEntry: true, file } },
    });

/** Resolves when the browser has loaded the component. */
const componentLoaded = (page: Page): Promise<unknown> =>
  page.waitForFunction(() =>
    Boolean(window.customElements.get("up-html-editor")),
  );

/** Holds the matching request back until the returned function is called. */
async function holdBack(page: Page, url: string): Promise<() => void> {
  const release = Promise.withResolvers<boolean>();
  await page.route(url, async (route) => {
    await release.promise;
    await route.continue();
  });
  return () => {
    release.resolve(true);
  };
}

/** How often each element, and each attribute with its value, is in the HTML. */
function contentCounts(
  page: Page,
  html: string,
): Promise<Record<string, number>> {
  return page.evaluate((value) => {
    const counts: Record<string, number> = {};
    const parsed = new DOMParser().parseFromString(value, "text/html");
    for (const element of parsed.body.querySelectorAll("*")) {
      const names = [element.localName];
      for (const { name, value: written } of element.attributes) {
        names.push(`${element.localName} ${name}=${written}`);
      }
      for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
    }
    return counts;
  }, html);
}

test.describe("Simple Content's HTML editor", () => {
  let admin: APIRequestContext;
  let fname: string;
  let pageErrors: string[] = [];

  test.beforeAll(async ({ playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    fname = uniqueFname("cms-editor");
  });

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await loginViaUrl(page, config.users.admin);
  });

  test.afterEach(() => {
    expect(pageErrors).toEqual([]);
  });

  test.afterAll(async () => {
    await deletePortlet(admin, fname);
    await admin.dispose();
  });

  /** Publishes the portlet with this content, as stored content. */
  async function store(
    content: string,
    preferences: Record<string, string> = {},
  ): Promise<void> {
    await publishPortlet(admin, {
      fname,
      title: fname,
      webapp: "/SimpleContentPortlet",
      portletName: "cms",
      preferences: { content: escapeXml(content), ...preferences },
    });
  }

  async function openPage(page: Page): Promise<void> {
    await page.goto(`${config.url}p/${fname}/max/render.uP?pCm=config`);
  }

  async function openEditor(page: Page): Promise<void> {
    await openPage(page);
    await expect(text(page)).toBeVisible();
  }

  /** What is stored now, read from the configuration page. */
  async function stored(page: Page): Promise<string> {
    await openEditor(page);
    const html = await box(page).inputValue();
    return html.replaceAll(/>\s+</g, "><").trim();
  }

  /** The text box takes and saves HTML by itself. */
  async function expectPlainBox(page: Page): Promise<void> {
    await expect(page.locator("up-html-editor")).toHaveCount(0);
    await expect(box(page)).toBeVisible();
    await expect(box(page)).toBeEditable();
    await box(page).fill("<p>plain</p>");
    await saveChanges(page);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    expect(await stored(page)).toBe("<p>plain</p>");
  }

  test("shows the editor in place of the text box", async ({ page }) => {
    await store("<p>word</p>");
    await openEditor(page);
    await expect(page.locator("up-html-editor")).toHaveCount(1);
    await expect(box(page)).toBeHidden();
    await expect(text(page)).toHaveText("word");
  });

  /*
   * One save for each button: what is stored first, which element's word is
   * selected, what is done, and what is stored afterwards.
   */
  const item = "<ul><li>one</li><li>two</li></ul>";
  const table =
    '<table><tbody><tr><th scope="col">day</th></tr><tr><td>mon</td></tr></tbody></table>';
  const buttons: {
    name: string;
    content?: string;
    select?: string;
    fill?: Record<string, string>;
    result: string | RegExp;
  }[] = [
    {
      name: "paragraph",
      content: "<h2>word</h2>",
      select: "h2",
      result: "<p>word</p>",
    },
    { name: "heading-2", result: "<h2>word</h2>" },
    { name: "heading-3", result: "<h3>word</h3>" },
    { name: "heading-4", result: "<h4>word</h4>" },
    { name: "bold", result: "<p><strong>word</strong></p>" },
    { name: "italic", result: "<p><em>word</em></p>" },
    { name: "strike", result: "<p><s>word</s></p>" },
    { name: "code", result: "<p><code>word</code></p>" },
    { name: "subscript", result: "<p><sub>word</sub></p>" },
    { name: "superscript", result: "<p><sup>word</sup></p>" },
    {
      name: "clear",
      content: "<p><strong>word</strong></p>",
      result: "<p>word</p>",
    },
    { name: "bullet-list", result: "<ul><li>word</li></ul>" },
    { name: "ordered-list", result: "<ol><li>word</li></ol>" },
    {
      name: "indent",
      content: item,
      select: "li:nth-child(2) p",
      result: "<ul><li>one<ul><li>two</li></ul></li></ul>",
    },
    {
      name: "outdent",
      content: "<ul><li>one<ul><li>two</li></ul></li></ul>",
      select: "li li p",
      result: item,
    },
    { name: "quote", result: "<blockquote><p>word</p></blockquote>" },
    { name: "code-block", result: "<pre><code>word</code></pre>" },
    { name: "line", result: /<hr ?\/?>/ },
    {
      name: "link",
      fill: { Address: "https://example.org/a_(b)?c=1&d=2" },
      result:
        '<p><a href="https://example.org/a_%28b%29?c=1&amp;d=2">word</a></p>',
    },
    {
      name: "unlink",
      content: '<p><a href="/x">word</a></p>',
      result: "<p>word</p>",
    },
    {
      name: "image",
      fill: {
        Address: MAP,
        Description: 'What\'s new? 50% & "more": a/b',
        "Width in pixels": "200",
        "Height in pixels": "120",
      },
      result:
        /<img (?=[^>]*src="\/SimpleContentPortlet\/content\/1\/map\.png")(?=[^>]*alt="What's new\? 50% &amp; &quot;more&quot;: a\/b")(?=[^>]*width="200")(?=[^>]*height="120")/,
    },
    {
      name: "table",
      result: /^(?=(?:.*<th scope="col" ?\/?>){3})(?=(?:.*<td>){6}).*<\/table>/,
    },
    {
      name: "row-add",
      content: table,
      select: "td",
      result: /<td>mon<\/td><\/tr><tr><td>.*<\/td><\/tr>/,
    },
    {
      name: "row-delete",
      content: table,
      select: "td",
      result: '<table><tbody><tr><th scope="col">day</th></tr></tbody></table>',
    },
    {
      name: "column-add",
      content: table,
      select: "td",
      result: /<td>mon<\/td><td>.*<\/td><\/tr>/,
    },
    {
      name: "column-delete",
      content: table.replaceAll("</tr>", "<td>x</td></tr>"),
      select: "tr:nth-child(2) td:nth-child(2)",
      result: table,
    },
    {
      name: "header-row",
      content: table.replaceAll(/<(\/?)th(?: scope="col")?>/g, "<$1td>"),
      select: "td",
      result: table,
    },
    {
      name: "caption",
      content: table,
      select: "td",
      fill: { "Table caption": "Office hours" },
      result: table.replace(
        "<tbody>",
        "<caption>Office hours</caption><tbody>",
      ),
    },
    {
      name: "table-delete",
      content: `<p>word</p>${table}`,
      select: "td",
      result: "<p>word</p>",
    },
  ];
  for (const { name, content, select, fill, result } of buttons) {
    test(`keeps what the button ${name} writes`, async ({ page }) => {
      await store(content ?? "<p>word</p>");
      await openEditor(page);
      await selectWord(page, select ?? "p");
      await tool(page, name).click();
      if (fill !== undefined) await fillDialog(page, fill);
      await saveChanges(page);
      if (typeof result === "string") {
        expect(await stored(page)).toBe(result);
      } else {
        expect(await stored(page)).toMatch(result);
      }
    });
  }

  test("undoes and redoes before a save", async ({ page }) => {
    await store("<p>word</p>");
    await openEditor(page);
    await selectWord(page, "p");
    await tool(page, "bold").click();
    await tool(page, "undo").click();
    await expect(text(page).locator("strong")).toHaveCount(0);
    await tool(page, "redo").click();
    await saveChanges(page);
    expect(await stored(page)).toBe("<p><strong>word</strong></p>");
  });

  test("saves what is typed as HTML, and a second save changes nothing", async ({
    page,
  }) => {
    const everything = [
      "<h1>1</h1><h2>2</h2><h3>3</h3><h4>4</h4><h5>5</h5><h6>6</h6>",
      "<p><strong>a</strong> <em>b</em> <s>c</s> <code>d</code> e<sub>1</sub><sup>2</sup><br>",
      '<a href="/uPortal/p/x">f</a> <a href="mailto:help@example.org">g</a> <a href="#top">h</a></p>',
      "<ul><li>i<ul><li>j</li></ul></li></ul><ol><li>k</li></ol>",
      "<blockquote><p>l</p></blockquote><hr><pre><code>m</code></pre>",
      `<p><img src="${MAP}" alt="What's new? 50% &amp; more" width="200" height="120"></p>`,
      '<table><caption>n</caption><tbody><tr><th scope="col">o</th><th scope="col">p</th></tr>',
      '<tr><th scope="row">q</th><td>r</td></tr><tr><td colspan="2">s</td></tr></tbody></table>',
    ].join("");
    await store("<p>word</p>");
    await openEditor(page);
    await tool(page, "source").click();
    const source = editor(page).locator(".cm-content");
    await source.fill(everything);
    await tool(page, "source-done").click();
    await expect(text(page).locator("caption, h1").first()).toBeVisible();
    await saveChanges(page);
    const first = await stored(page);

    expect(await contentCounts(page, first)).toEqual(
      await contentCounts(page, everything),
    );
    await expect(
      editor(page).getByText("parts that the editor doesn’t keep"),
    ).toHaveCount(0);

    // A change, so that the editor writes the whole content again
    await text(page).locator("h1").click();
    await page.keyboard.press("End");
    await page.keyboard.type("x");
    await saveChanges(page);
    expect(await stored(page)).toBe(first.replace("<h1>1<", "<h1>1x<"));
  });

  test("refuses a phone number as a link and markup in a description", async ({
    page,
  }) => {
    await store("<p>word</p>");
    await openEditor(page);
    await selectWord(page, "p");
    await tool(page, "link").click();
    await fillDialog(page, { Address: "tel:+15550100" });
    await expect(editor(page).getByRole("alert")).toContainText(
      "Enter a web address",
    );
    await editor(page).getByRole("button", { name: "Cancel" }).click();
    await tool(page, "image").click();
    await fillDialog(page, { Address: MAP, Description: "a < b" });
    await expect(editor(page).getByRole("alert")).toContainText(
      "angle brackets",
    );
    await expect(box(page)).toHaveValue("<p>word</p>");
  });

  test("names what a save removes, and saves unchanged content as it was", async ({
    page,
  }) => {
    await store('<div class="lead"><p>word</p></div>');
    await openEditor(page);
    await expect(
      editor(page).getByText("parts that the editor doesn’t keep"),
    ).toBeVisible();
    await expect(box(page)).toHaveValue('<div class="lead"><p>word</p></div>');
    await saveChanges(page);
    expect(await stored(page)).toBe('<div class="lead"><p>word</p></div>');
  });

  test("saves content that has styles", async ({ page }) => {
    await store(
      '<style>p { color: red; }</style><p style="text-align: center" class="lead">word</p>',
    );
    await openEditor(page);
    await saveChanges(page);
    await expect(page.locator("p.lead")).toHaveText("word");
    expect(await stored(page)).toBe('<p class="lead">word</p>');
  });

  test("goes on with what was typed after the browser's Back", async ({
    page,
  }) => {
    await store("<p>word</p>");
    await openEditor(page);
    await text(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type("s");
    await page.goto(`${config.url}p/${fname}/max/render.uP`);
    await page.goBack();
    // Browsers may restore the text box, or load the page again
    await expect(text(page)).toHaveText(/^words?$/);
  });

  test("shows one editor for each copy of a portlet that is on the page twice", async ({
    page,
  }) => {
    // The portlet is also in a region of the layout
    await page.goto(`${config.url}p/legal-footer/max/render.uP?pCm=config`);
    const boxes = page.locator("textarea[id$='content']");
    await expect(page.locator("up-html-editor .ProseMirror")).toHaveCount(
      await boxes.count(),
    );
    expect(await boxes.count()).toBeGreaterThanOrEqual(2);
    await expect(boxes.filter({ visible: true })).toHaveCount(0);
  });

  test("is in the window with a portlet's settings", async ({ page }) => {
    await page.goto(config.url);
    const link = page.locator(
      "section.up-portlet-wrapper.legal-footer a.configure",
    );
    await link.focus();
    await page.keyboard.press("Enter");
    const window = page.locator("#config-lightbox");
    const inWindow = window.locator("up-html-editor");
    await inWindow.locator(".ProseMirror").click();
    await expect(window.locator("textarea")).toBeHidden();

    // Escape closes the editor's dialog, and not the window
    await inWindow.locator('[data-tool="link"]').click();
    await expect(inWindow.locator("form")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(inWindow.locator("form")).toHaveCount(0);
    await expect(window).toBeVisible();

    await page.keyboard.press("End");
    await page.keyboard.type("typed");
    await expect(window.locator("textarea")).toHaveValue(/typed/);
    await window.getByRole("button", { name: "Return without saving" }).click();
    await expect(window).toBeHidden();
  });

  test.describe("the plain text box", () => {
    test("stays without a manifest", async ({ page }) => {
      await store("<p>word</p>");
      await page.route(MANIFEST, (route) => route.fulfill({ status: 404 }));
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      await expectPlainBox(page);
    });

    test("stays when the manifest is not JSON", async ({ page }) => {
      await store("<p>word</p>");
      await page.route(MANIFEST, (route) => route.fulfill({ body: "<html>" }));
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      await expectPlainBox(page);
    });

    test("stays when the portal has no such component", async ({ page }) => {
      await store("<p>word</p>");
      await page.route(MANIFEST, (route) => route.fulfill({ json: {} }));
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      await expectPlainBox(page);
    });

    test("stays when the manifest is null", async ({ page }) => {
      await store("<p>word</p>");
      await page.route(MANIFEST, (route) => route.fulfill({ body: "null" }));
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      await expectPlainBox(page);
    });

    for (const file of [
      "https://example.org/x.js",
      "//example.org/x.js",
      "/x.js",
      "../x.js",
      "assets/../../x.js",
      "assets/%2e%2e/x.js",
      String.raw`assets\x.js`,
      "data:text/javascript,1",
      7,
    ]) {
      test(`stays when the manifest names ${file}`, async ({ page }) => {
        const requested: string[] = [];
        page.on("request", (request) => {
          if (/\/x\.js/.test(request.url())) requested.push(request.url());
        });
        await store("<p>word</p>");
        await page.route(MANIFEST, manifestOf(file));
        const kept = givenUp(page);
        await openPage(page);
        await kept;
        expect(requested).toEqual([]);
        await expectPlainBox(page);
      });
    }

    test("stays when the component doesn't load", async ({ page }) => {
      await store("<p>word</p>");
      await page.route(MODULE, (route) => route.abort());
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      await expectPlainBox(page);
    });

    test("stays when the component loads too late", async ({ page }) => {
      await store("<p>word</p>");
      const release = await holdBack(page, MODULE);
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      release();
      await componentLoaded(page);
      await expectPlainBox(page);
    });

    test("stays for someone who has begun to type in it", async ({ page }) => {
      await store("<p>word</p>");
      const release = await holdBack(page, MANIFEST);
      await openPage(page);
      await box(page).fill("<p>typed</p>");
      release();
      await componentLoaded(page);
      await expect(box(page)).toHaveValue("<p>typed</p>");
      await expectPlainBox(page);
    });

    test("stays for someone who has gone to it", async ({ page }) => {
      await store("<p>word</p>");
      const release = await holdBack(page, MANIFEST);
      await openPage(page);
      await box(page).focus();
      release();
      await componentLoaded(page);
      await page.keyboard.type("x");
      await expect(box(page)).toHaveValue(/x/);
      await expectPlainBox(page);
    });

    test("stays when the manifest is not answered in time", async ({
      page,
    }) => {
      await store("<p>word</p>");
      const release = await holdBack(page, MANIFEST);
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      release();
      await expectPlainBox(page);
    });

    test("stays when the manifest is somewhere else", async ({ page }) => {
      await store("<p>word</p>");
      await page.route(MANIFEST, (route) =>
        route.fulfill({
          status: 302,
          headers: { location: `${config.url}elsewhere.json` },
        }),
      );
      const kept = givenUp(page);
      await openPage(page);
      await kept;
      await expectPlainBox(page);
    });

    test("is used for content that is stored as it is", async ({ page }) => {
      const html = '<div class="x"><script>1</script></div>';
      await store(html, { cleanContent: "false" });
      const requested: string[] = [];
      page.on("request", (request) => {
        if (request.url().endsWith("manifest.json")) {
          requested.push(request.url());
        }
      });
      await openPage(page);
      await expect(box(page)).toBeVisible();
      await expect(box(page)).toHaveValue(html);
      await page.waitForLoadState("load");
      expect(requested).toEqual([]);
      await saveChanges(page);
      await openPage(page);
      await expect(box(page)).toHaveValue(html);
    });
  });
});
