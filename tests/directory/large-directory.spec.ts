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
import { GroupsAdministrationPage } from "../ux/admin/pages/groups-administration.page";
import { LAYOUT_JSON } from "../ux/utils/layout-api";
import {
  deletePortlet,
  publishPortlet,
  TEXT_PORTLET,
  uniqueFname,
} from "../ux/utils/published-portlets";
import {
  clickToNavigate,
  portletContent,
  selectEntityBySearch,
} from "../ux/utils/ux-admin-utils";
import { loginViaApi, loginViaUrl } from "../ux/utils/ux-general-utils";

/*
 * SmartLDAP with 50,000 people and 2,102 groups. openldap/large-ldif.mjs says who is in which group.
 * The portal reads the directory with an account that has the limits of docs/UPGRADING-6.0.md.
 *
 * Needs LARGE_DIRECTORY=1 and a portal that configure.sh pointed at that directory.
 * docs/authentication.md has the commands.
 */
declare const process: { env: Record<string, string | undefined> };

test.skip(
  (process.env.LARGE_DIRECTORY ?? "") === "",
  "needs the directory of large-ldif.mjs (LARGE_DIRECTORY)",
);
test.describe.configure({ timeout: 120_000 });

const dn = (group: string): string => `cn=${group},ou=groups,dc=example,dc=edu`;

/** Signs a person in and returns the milliseconds until their layout was there. */
async function signIn(
  request: APIRequestContext,
  person: string,
): Promise<number> {
  const start = Date.now();
  await request.get<unknown>(
    `${config.url}Login?userName=${person}&password=${person}`,
  );
  const layout = await request.get<{ user: string }>(LAYOUT_JSON);
  const { user } = await layout.json();
  expect(user).toBe(person);
  return Date.now() - start;
}

test("groups of 40,000, of 50 and of other groups give a portlet to their members only", async ({
  playwright,
}) => {
  const admin = await playwright.request.newContext();
  await loginViaApi(admin, config.users.admin);
  const portlets: Record<string, string> = {};
  try {
    for (const group of ["students", "course7", "department0"]) {
      const fname = uniqueFname(`large-${group}`);
      portlets[group] = fname;
      await publishPortlet(admin, {
        ...TEXT_PORTLET,
        fname,
        title: fname,
        group: dn(group),
      });
    }
    for (const { person, groups } of [
      // course7 is in department0
      { person: "person140", groups: ["students", "course7", "department0"] },
      // In course0, which is in department0 too
      { person: "person0", groups: ["students", "department0"] },
      { person: "person39999", groups: ["students"] },
      { person: "person40000", groups: [] },
    ]) {
      const request = await playwright.request.newContext();
      await signIn(request, person);
      const found: string[] = [];
      for (const [group, fname] of Object.entries(portlets)) {
        const response = await request.get<unknown>(
          `${config.url}api/v4-3/portlet/${fname}.html`,
        );
        if (response.status() === 200) found.push(group);
      }
      expect(found, person).toEqual(groups);
      await request.dispose();
    }
  } finally {
    for (const fname of Object.values(portlets)) {
      await deletePortlet(admin, fname);
    }
    await admin.dispose();
  }
});

test("200 people sign in, 20 at a time", async ({ playwright }) => {
  const waiting = Array.from(
    { length: 200 },
    (_, index) => `person${index * 249}`,
  );
  const times: number[] = [];
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      for (let person = waiting.pop(); person; person = waiting.pop()) {
        const request = await playwright.request.newContext();
        times.push(await signIn(request, person));
        await request.dispose();
      }
    }),
  );
  expect(times).toHaveLength(200);
  // About 3 s was seen with 30 at a time
  expect(Math.max(...times), "the longest sign-in").toBeLessThan(15_000);
});

test("an administrator finds the group of 40,000 and opens it", async ({
  page,
}) => {
  await loginViaUrl(page, config.users.admin);
  const groups = await GroupsAdministrationPage.open(page);
  await groups.pickGroup();
  const content = portletContent(page, "groupsmanager");
  await selectEntityBySearch(content, "students", dn("students"));
  await clickToNavigate(
    page,
    content.getByRole("button", { name: "Next", exact: true }),
  );
  await expect(
    content.getByRole("heading", { name: dn("students") }),
  ).toBeVisible();
});
