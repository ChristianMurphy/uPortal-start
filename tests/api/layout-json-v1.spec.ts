import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../general-config";
import {
  loginViaApi,
  loginViaUrl,
  sessionCsrfHeaders,
} from "../ux/utils/ux-general-utils";
import { LAYOUT_API } from "../ux/utils/layout-api";
import {
  deletePortlet,
  publishPortlet,
  TEXT_PORTLET,
  uniqueFname,
} from "../ux/utils/published-portlets";
import { importLocalAccount } from "../ux/utils/local-account-utils";
import { UserAdministrationPage } from "../ux/admin/pages/user-administration.page";

/*
 * The first version of the layout as JSON, and the older address that redirects
 * to it. Both answered 500 from uPortal 5.0 on, because the stylesheet they
 * asked for was gone. New clients use /api/v4-3/dlm/layout.json.
 */
interface Portlets {
  portlets: Record<string, string>[];
}

interface LayoutV1 {
  user: string;
  locale: string;
  layout: {
    header: Portlets;
    folders: (Portlets & { id: string; title: string })[];
    footer: Portlets;
  };
}

interface LayoutV43 {
  layout: {
    globals: Record<string, string>;
    navigation: { tabs: LayoutNode[] };
  };
}

interface LayoutNode {
  ID: string;
  name: string;
  fname?: string;
  parameters?: Record<string, string>;
  content?: LayoutNode[];
}

/** The portlets below a node of v4-3, without those hidden from mobile devices. */
function fnames(node: LayoutNode): string[] {
  if (node.fname !== undefined) {
    return node.parameters?.hideFromMobile === "true" ? [] : [node.fname];
  }
  return (node.content ?? []).flatMap((child) => fnames(child));
}

/** Compares both addresses with v4-3, and returns the number of tabs. */
async function checkLayout(
  request: APIRequestContext,
  user: string,
): Promise<number> {
  const current = await request.get<LayoutV43>(
    `${config.url}api/v4-3/dlm/layout.json`,
  );
  const currentJson = await current.json();
  const { tabs } = currentJson.layout.navigation;
  const expected = tabs.map((tab) => ({ id: tab.ID, fnames: fnames(tab) }));
  expect(expected.flatMap((tab) => tab.fnames)).not.toEqual([]);

  for (const path of ["layout.json", "api/v1/dlm/layout.json"]) {
    const response = await request.get<LayoutV1>(`${config.url}${path}`);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const json = await response.json();
    expect(json.user).toBe(user);
    expect(json.locale).toMatch(/^en/);
    expect(json.layout.header.portlets).toBeInstanceOf(Array);
    expect(json.layout.footer.portlets).toBeInstanceOf(Array);
    expect(
      json.layout.folders.map((folder) => ({
        id: folder.id,
        fnames: folder.portlets.map((portlet) => portlet.fname),
      })),
    ).toEqual(expected);
    for (const portlet of json.layout.folders.flatMap((f) => f.portlets)) {
      expect(new Set(Object.keys(portlet))).toEqual(
        new Set(["fname", "title", "url", "description", "iconUrl"]),
      );
      expect(portlet.url).toMatch(/^\/uPortal\/.*\/render\.uP(\?|$)/);
    }
    // The addresses lead somewhere
    const [first] = json.layout.folders.flatMap((folder) => folder.portlets);
    for (const address of [first.url, first.iconUrl]) {
      const target = await request.get<unknown>(
        new URL(address, config.url).href,
      );
      expect(target.status(), address).toBe(200);
    }
  }
  return expected.length;
}

/** A session's answers of both versions. */
async function readBoth(
  request: APIRequestContext,
): Promise<{ v1: LayoutV1; v43: LayoutV43 }> {
  const v1 = await request.get<LayoutV1>(`${config.url}api/v1/dlm/layout.json`);
  const v43 = await request.get<LayoutV43>(
    `${config.url}api/v4-3/dlm/layout.json`,
  );
  expect([v1.status(), v43.status()]).toEqual([200, 200]);
  return { v1: await v1.json(), v43: await v43.json() };
}

function listed(layout: LayoutV1): string[] {
  return layout.layout.folders.flatMap((folder) =>
    folder.portlets.map((portlet) => portlet.fname),
  );
}

test.describe("The first version of layout.json", () => {
  test("gives a guest the portlets of each tab", async ({ request }) => {
    expect(await checkLayout(request, "guest")).toBeGreaterThan(0);
  });

  test("gives a signed-in user the portlets of each tab", async ({
    request,
  }) => {
    await loginViaApi(request, config.users.student);
    expect(
      await checkLayout(request, config.users.student.username),
    ).toBeGreaterThan(0);
  });

  /*
   * An administrator who impersonates the user doesn't see a portlet with
   * blockImpersonation. The user's own session has the same layout, and the
   * answers of the two are cached apart. The portlet's icon address has
   * characters that JSON escapes.
   */
  test("leaves out blocked portlets for an administrator only", async ({
    page,
    playwright,
  }) => {
    test.setTimeout(90_000);
    const admin = await playwright.request.newContext();
    const editor = await playwright.request.newContext();
    const user = await playwright.request.newContext();
    const fname = uniqueFname("blocked");
    const icon = String.raw`/icon.png?a="b"\c`;
    await loginViaApi(admin, config.users.admin);
    await publishPortlet(admin, {
      ...TEXT_PORTLET,
      fname,
      title: fname,
      group: "Authenticated Users",
      parameters: { blockImpersonation: "true", mobileIconUrl: icon },
    });
    try {
      const account = await importLocalAccount(admin, "layoutjson", "Lou", {});
      await loginViaApi(editor, account);
      const added = await editor.post<unknown>(LAYOUT_API, {
        form: { action: "addPortlet", fname, tabName: "Welcome" },
        headers: await sessionCsrfHeaders(editor),
      });
      expect(added.status()).toBe(200);

      // A new sign-in, because a session that added a portlet has more
      // attributes on it than one that loaded the layout
      await loginViaApi(user, account);
      const own = await readBoth(user);
      expect(listed(own.v1)).toContain(fname);
      const portlets = own.v1.layout.folders.flatMap((tab) => tab.portlets);
      expect(portlets.find((portlet) => portlet.fname === fname)?.iconUrl).toBe(
        icon,
      );
      expect(own.v43.layout.globals.userImpersonation).toBe("false");

      await loginViaUrl(page, config.users.admin);
      const users = await UserAdministrationPage.open(page);
      await users.find(account.username);
      await users.impersonate("Default Profile");
      const swapped = await readBoth(page.request);
      expect(swapped.v1.user).toBe(account.username);
      expect(listed(swapped.v1)).toEqual(
        listed(own.v1).filter((name) => name !== fname),
      );

      // The current version lists them, and says that this is impersonation
      own.v43.layout.globals.userImpersonation = "true";
      expect(swapped.v43).toEqual(own.v43);

      own.v43.layout.globals.userImpersonation = "false";
      expect(await readBoth(user)).toEqual(own);
    } finally {
      await editor.dispose();
      await user.dispose();
      await deletePortlet(admin, fname);
      await admin.dispose();
    }
  });
});
