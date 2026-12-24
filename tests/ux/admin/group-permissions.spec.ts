import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import {
  loginViaApi,
  loginViaUrl,
  sessionCsrfHeaders,
} from "../utils/ux-general-utils";
import { importXml } from "../utils/local-account-utils";
import { GroupsAdministrationPage } from "./pages/groups-administration.page";
import { PermissionsManagerPage } from "./pages/permissions-manager.page";

/*
 * The permissions page of a group in Groups Administration. In uPortal 5 it is
 * always empty, because the portal looks for a person with the group's key.
 *
 * Each test imports a group without members, so what it may do changes nothing
 * for the users of other specs.
 */
test.describe("Groups Administration: permissions of a group", () => {
  test.describe.configure({ timeout: 90_000 });

  let admin: APIRequestContext;
  let group: string;

  test.beforeEach(async ({ page, playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    group = `E2E Readers ${Date.now()}-${test.info().workerIndex}`;
    await importXml(
      admin,
      "readers.group-membership.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
<group script="classpath://org/jasig/portal/io/import-group_membership_v3-2.crn">
    <name>${group}</name>
    <entity-type>org.apereo.portal.security.IPerson</entity-type>
    <creator>system</creator>
    <description>Imported by the Playwright group-permissions spec</description>
    <children/>
</group>`,
    );
    await loginViaUrl(page, config.users.admin);
  });

  /*
   * A group that is deleted leaves its permissions behind, and with one of
   * those /api/permissionAssignments answers 500 for the other specs.
   */
  async function removePermissions(): Promise<void> {
    const entities = await admin.get<{
      jsonEntityBeanList: { name: string; principalString: string }[];
    }>(`${config.url}api/entities.json`, {
      params: { q: group, "entityType[]": "group" },
    });
    expect(entities.status()).toBe(200);
    const { jsonEntityBeanList } = await entities.json();
    const principal = jsonEntityBeanList[0].principalString;
    const stored = await admin.get<{
      permissionsList: { owner: string; activity: string; target: string }[];
    }>(`${config.url}api/permissionAssignments`, { params: { principal } });
    expect(stored.status()).toBe(200);
    const { permissionsList } = await stored.json();
    for (const { owner, activity, target } of permissionsList) {
      const removed = await admin.post<unknown>(
        `${config.url}api/deletePermission`,
        {
          headers: await sessionCsrfHeaders(admin),
          form: { principal, owner, activity, target },
        },
      );
      expect(removed.status()).toBe(200);
    }
  }

  test.afterEach(async ({ page }) => {
    await removePermissions();
    const groups = await GroupsAdministrationPage.open(page);
    await groups.openGroup(group);
    await groups.deleteGroup();
    await admin.dispose();
  });

  test("shows a permission that the group was given, and edits it", async ({
    page,
  }) => {
    const permissions = await PermissionsManagerPage.open(page);
    await permissions.openPermission("Error Channel", "View");
    await permissions.addAssignment();
    await permissions.chooseTarget("Stack Trace");
    await permissions.choosePrincipal(group, group);
    await permissions.decide(group, "GRANT");

    const groups = await GroupsAdministrationPage.open(page);
    await groups.openGroup(group);
    await groups.viewPermissions();
    const row = groups.assigned(group);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Error Channel");
    await expect(row).toContainText("Stack Trace");
    await expect(row).toContainText("View");

    await groups.edit(row);
    const editor = PermissionsManagerPage.on(page, "groupsmanager");
    await expect(editor.decided(group)).toHaveText("Grant");
    await editor.decide(group, "INHERIT");

    const changed = await GroupsAdministrationPage.open(page);
    await changed.openGroup(group);
    await changed.viewPermissions();
    await expect(changed.assigned(group)).toHaveCount(0);
  });

  test("shows the key of a portlet that is gone", async ({ page }) => {
    const target = "PORTLET_ID.999999999";
    await importXml(
      admin,
      "readers.permission-set.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
<permission-set script="classpath://org/jasig/portal/io/import-permission_set_v3-1.crn">
    <owner>UP_PORTLET_SUBSCRIBE</owner>
    <principal-type>org.apereo.portal.groups.IEntityGroup</principal-type>
    <principal><group>${group}</group></principal>
    <activity>BROWSE</activity>
    <target permission-type="GRANT"><literal>${target}</literal></target>
</permission-set>`,
    );
    const groups = await GroupsAdministrationPage.open(page);
    await groups.openGroup(group);
    await groups.viewPermissions();
    const row = groups.assigned(group);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(target);

    await groups.edit(row);
    const editor = PermissionsManagerPage.on(page, "groupsmanager");
    await expect(editor.decided(group)).toHaveText("Grant");
  });
});
