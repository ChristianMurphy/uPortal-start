import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../general-config";
import { layoutTabs } from "../ux/utils/layout-api";
import { importXml } from "../ux/utils/local-account-utils";
import { loginViaApi, logoutViaApi } from "../ux/utils/ux-general-utils";

/*
 * What the portal knows about a person comes from CAS and from the directory.
 * The directory's value counts where both have one, and CAS adds the rest. A
 * group, and with it the tab "Chemistry", can follow from either.
 *
 * Needs a portal with -PauthMode=cas that configure.sh has pointed at
 * directory.mjs, the CAS server of cas/compose.yaml, and
 * DIRECTORY_CONTROL_URL=http://localhost:1391/.
 */
// Provided by Node at run time; declared here so tsc does not need @types/node.
declare const process: { env: Record<string, string | undefined> };
declare const Buffer: { from(text: string, encoding: "base64url"): object };

const CONTROL = process.env.DIRECTORY_CONTROL_URL ?? "";
const TAB = "Chemistry";

test.skip(CONTROL === "", "needs the directory of directory.mjs");
test.skip(config.authMode !== "cas", "needs a portal with -PauthMode=cas");

type Claims = Record<string, unknown>;

const CLAIMS = [
  "sub",
  "name",
  "email",
  "badge",
  "eduPersonAffiliation",
  "employeeType",
];

/** The signed-in person's attributes, as the portal gives them to an application. */
async function attributes(request: APIRequestContext): Promise<Claims> {
  const response = await request.get<unknown>(
    `${config.url}api/v5-1/userinfo?claims=${CLAIMS.join(",")}`,
  );
  expect(response.status()).toBe(200);
  const token = await response.text();
  const json = Buffer.from(token.split(".")[1], "base64url");
  const all = JSON.parse(String(json)) as Claims;
  return Object.fromEntries(
    Object.entries(all).filter(([claim]) => CLAIMS.includes(claim)),
  );
}

/** At CAS, not with the portal's own login, which would leave CAS out. */
async function signIn(
  request: APIRequestContext,
  username: string,
): Promise<void> {
  const service = encodeURIComponent(`${config.url}Login`);
  const address = `${config.casUrl}login?service=${service}`;
  const form = await request.get<unknown>(address);
  const page = await form.text();
  const execution = /name="execution" value="([^"]+)"/.exec(page)?.[1] ?? "";
  const response = await request.post<unknown>(address, {
    form: { username, password: username, execution, _eventId: "submit" },
  });
  expect(response.status()).toBe(200);
  expect(response.url()).toContain(config.url);
}

async function tabNames(request: APIRequestContext): Promise<string[]> {
  const tabs = await layoutTabs(request);
  return tabs.map(({ name }) => name);
}

const BOTH = {
  sub: "cas-both",
  name: "Bao Of-Directory",
  email: "bao@directory.example.edu",
  employeeType: ["chemist"],
  badge: ["C-17"],
  eduPersonAffiliation: ["staff", "member"],
};
const ONLY_CAS = {
  sub: "cas-only",
  name: "Zoë Müller-Łukasz 学生",
  email: "zoe@cas.example.edu",
  employeeType: ["chemist"],
};

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext();
  await loginViaApi(admin, config.users.admin);
  const response = await admin.get<{ name: string; xml: string }[]>(
    `${CONTROL}data`,
  );
  for (const { name, xml } of await response.json()) {
    await importXml(admin, name, xml);
  }
  await admin.dispose();
});

test("the directory's value counts, and CAS adds the rest", async ({
  page,
}) => {
  await signIn(page.request, "cas-both");
  expect(await attributes(page.request)).toEqual(BOTH);
  expect(await tabNames(page.request)).toContain(TAB);
  await page.goto(config.url);
  await expect(page.locator("div.user-name")).toContainText(BOTH.name);
});

test("a person whom only CAS knows gets a name and a group", async ({
  page,
}) => {
  await signIn(page.request, "cas-only");
  expect(await attributes(page.request)).toEqual(ONLY_CAS);
  expect(await tabNames(page.request)).toContain(TAB);
  await page.goto(config.url);
  await expect(page.locator("div.user-name")).toContainText(ONLY_CAS.name);
});

test("the next person in the same browser gets nothing of the one before", async ({
  request,
}) => {
  await signIn(request, "cas-both");
  expect(await attributes(request)).toEqual(BOTH);
  await logoutViaApi(request);
  await signIn(request, "cas-only");
  expect(await attributes(request)).toEqual(ONLY_CAS);
  await logoutViaApi(request);

  // Neither CAS nor the directory has more than the user name
  await signIn(request, "cas-bare");
  expect(await attributes(request)).toEqual({
    sub: "cas-bare",
    name: "cas-bare",
  });
  expect(await tabNames(request)).not.toContain(TAB);
});
