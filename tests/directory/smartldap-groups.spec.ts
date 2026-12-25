/**
 * Licensed to Apereo under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright ownership. Apereo
 * licenses this file to you under the Apache License, Version 2.0 (the "License"); you may not use
 * this file except in compliance with the License. You may obtain a copy of the License at the
 * following location:
 *
 * <p>http://www.apache.org/licenses/LICENSE-2.0
 *
 * <p>Unless required by applicable law or agreed to in writing, software distributed under the
 * License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either
 * express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../general-config";
import { LAYOUT_JSON, layoutTabs } from "../ux/utils/layout-api";
import { importXml } from "../ux/utils/local-account-utils";
import { loginViaApi, logoutViaApi } from "../ux/utils/ux-general-utils";
import { readFixtures } from "./openldap/fixtures.mjs";

/*
 * SmartLDAP groups from an LDAP directory. A person known only to the directory signs in through the
 * portal's own LDAP and gets a tab and a portlet from the group they are in (SmartChem, from
 * cn=chemists), and from the group that group belongs to (SmartSci, from cn=scientists, the group in
 * a group). A wrong password is refused.
 *
 * openldap/start.sh runs the directory. configure.sh sets how SmartLDAP reads a person's groups
 * (personGroupsFrom: memberOf or members), and CI runs the spec once for each.
 *
 * Needs a portal with its own LDAP sign-in (not -PauthMode=cas) pointed at the directory, its people
 * and groups loaded, and SMARTLDAP_DIRECTORY set.
 */
declare const process: { env: Record<string, string | undefined> };

const READY = process.env.SMARTLDAP_DIRECTORY ?? "";

test.skip(READY === "", "needs the SmartLDAP directory (SMARTLDAP_DIRECTORY)");
test.skip(
  config.authMode === "cas",
  "needs the portal's own LDAP sign-in, not CAS",
);

type Person = { username: string; password: string; displayName: string };

/** A person in the directory only, a member of cn=chemists (and so of cn=scientists above it). */
const faculty: Person = {
  username: "ldapfaculty",
  // eslint-disable-next-line sonarjs/no-hardcoded-credentials
  password: "ldapfaculty",
  displayName: "Fran Faculty",
};

/** A person in the directory only, in no group. */
const staff: Person = {
  username: "ldapstaff",
  // eslint-disable-next-line sonarjs/no-hardcoded-credentials
  password: "ldapstaff",
  displayName: "Sam Staff",
};

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext();
  try {
    await loginViaApi(admin, config.users.admin);
    for (const { name, xml } of await readFixtures()) {
      await importXml(admin, name, xml);
    }
  } finally {
    await admin.dispose();
  }
});

/**
 * Sign in through the portal's own LDAP and confirm the session is the person's. loginViaApi is not
 * used because it asserts the display name, and that comes from a person-attribute source rather
 * than the sign-in itself.
 */
async function ldapSignIn(
  request: APIRequestContext,
  person: Person,
): Promise<void> {
  const response = await request.get<unknown>(
    `${config.url}Login?userName=${person.username}&password=${person.password}`,
  );
  expect(response.status()).toBe(200);
  const layout = await request.get<{ user: string; authenticated: string }>(
    LAYOUT_JSON,
  );
  const json = await layout.json();
  expect(json.authenticated, "signed in through LDAP").toBe("true");
  expect(json.user).toBe(person.username);
}

test("a person gets a tab and a portlet from a SmartLDAP group, directly and through a group in a group", async ({
  request,
}) => {
  await ldapSignIn(request, faculty);
  const tabs = await layoutTabs(request);
  const chem = tabs.find((tab) => tab.name === "SmartChem");
  const sci = tabs.find((tab) => tab.name === "SmartSci");
  // Direct member of cn=chemists: the SmartChem tab, with its calendar portlet.
  expect(chem, "SmartChem tab from cn=chemists (direct)").toBeDefined();
  expect(chem?.portlets, "the group's portlet").toContain("calendar");
  // cn=chemists is a member of cn=scientists, so SmartSci comes through the group in a group.
  expect(
    sci,
    "SmartSci tab from cn=scientists (group in a group)",
  ).toBeDefined();
  await logoutViaApi(request);
});

test("a person in no SmartLDAP group gets neither tab", async ({ request }) => {
  await ldapSignIn(request, staff);
  const tabs = await layoutTabs(request);
  const names = tabs.map((tab) => tab.name);
  expect(names, "no SmartChem for a non-member").not.toContain("SmartChem");
  expect(names, "no SmartSci for a non-member").not.toContain("SmartSci");
  await logoutViaApi(request);
});

test("the portal's own LDAP sign-in refuses a wrong password", async ({
  request,
}) => {
  const response = await request.get<unknown>(
    `${config.url}Login?userName=${faculty.username}&password=not-${faculty.password}`,
  );
  // A refused sign-in does not show the person's name.
  expect(await response.text()).not.toContain(faculty.displayName);
  // And the user stays a guest.
  const layout = await request.get<{ user: string }>(LAYOUT_JSON);
  const json = await layout.json();
  expect(json.user, "a wrong password leaves the user a guest").not.toBe(
    faculty.username,
  );
});
