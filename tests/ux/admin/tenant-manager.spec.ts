import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../../general-config";
import {
  loginViaApi,
  loginViaUrl,
  sessionCsrfHeaders,
} from "../utils/ux-general-utils";
import { exportedAccount, importXml } from "../utils/local-account-utils";
import { TenantManagerPage } from "./pages/tenant-manager.page";

/*
 * What Tenant Manager does today (TenantManagerController). ADR 0012 in
 * uPortal maps it to a server-rendered admin page. Adding a tenant imports a
 * set of template entities under the tenant's name: groups, users, fragments,
 * portlets and permissions. Each change ends on a report with the result of
 * each step.
 *
 * Known defects:
 * - The templates name the group "Respondr Theme Users" and the portlet with
 *   the fname weather, and the quickstart has neither. Without them, adding a
 *   tenant aborts after most entities were imported. The tenant isn't listed
 *   then, so nobody can remove them. The spec imports an empty group and a
 *   portlet for administrators first.
 * - Removing a tenant can't delete its fragments and groups, because the
 *   portal has no code that deletes those types. The report says so.
 *
 * Not covered: the mail with the administrator's first password, which needs
 * a mail server.
 *
 * Only the members of a tenant see its fragments and portlets, so nobody
 * else's page changes. What the removal leaves behind stays in the database.
 * The portlets are in the registry while the spec runs, and
 * portlet-modes.spec.ts leaves them out by name.
 */
const REQUIRED_USERNAME = "Required; max 100 characters, no spaces";
const REQUIRED_ORG =
  "Required; must match tenantOrg attribute of users in the tenancy";

const THEME_GROUP = `<?xml version="1.0" encoding="UTF-8"?>
<group script="classpath://org/jasig/portal/io/import-group_membership_v3-2.crn">
  <name>Respondr Theme Users</name>
  <entity-type>org.apereo.portal.security.IPerson</entity-type>
  <creator>system</creator>
  <description>Named by the tenant templates</description>
  <children/>
</group>`;
const WEATHER = "weather";
const WEATHER_PORTLET = `<?xml version="1.0" encoding="UTF-8"?>
<portlet-definition xmlns="https://source.jasig.org/schemas/uportal/io/portlet-definition" xmlns:up="https://source.jasig.org/schemas/uportal" version="4.0">
    <title>Weather</title>
    <name>Weather</name>
    <fname>${WEATHER}</fname>
    <desc>Named by the tenant templates</desc>
    <type>Portlet</type>
    <timeout>5000</timeout>
    <portlet-descriptor>
        <up:webAppName>/SimpleContentPortlet</up:webAppName>
        <up:portletName>cms</up:portletName>
    </portlet-descriptor>
    <category>Development</category>
    <group>Portal Administrators</group>
</portlet-definition>`;

test.describe("Tenant Manager", () => {
  test.describe.configure({ timeout: 120_000 });

  let admin: APIRequestContext;
  const published: string[] = [];

  async function exported(type: string, id: string): Promise<string> {
    const response = await admin.get<unknown>(
      `${config.url}api/entity/${type}/${encodeURIComponent(id)}`,
    );
    return response.text();
  }

  test.beforeEach(async ({ page, playwright }) => {
    admin = await playwright.request.newContext();
    await loginViaApi(admin, config.users.admin);
    await loginViaUrl(page, config.users.admin);
  });

  test.afterEach(async () => {
    // A portlet that the test deleted itself isn't an error
    for (const fname of published.splice(0)) {
      await admin.delete<unknown>(
        `${config.url}api/entity/portlet-definition/${fname}`,
        { headers: await sessionCsrfHeaders(admin) },
      );
    }
    await admin.dispose();
  });

  test("adds, changes and removes a tenant", async ({ page }) => {
    await importXml(
      admin,
      "Respondr_Theme_Users.group-membership.xml",
      THEME_GROUP,
    );
    await importXml(
      admin,
      `${WEATHER}.portlet-definition.xml`,
      WEATHER_PORTLET,
    );
    const stamp = `${Date.now()}`.slice(-9);
    const name = `E2E Tenant ${stamp}`;
    // Made from the name, because the test leaves the field empty
    const fname = `e2e_tenant_${stamp}`;
    const contact = `e2e-tenant-admin-${stamp}`;
    const logo = `${fname}-logo`;
    published.push(WEATHER, logo, `${fname}-skin`);

    const tenants = await TenantManagerPage.open(page);
    await tenants.add();
    await tenants.field("Name:").fill(name);
    await tenants.field("Admin Contact Username:").fill(contact);
    await tenants.field("Admin Contact Email:").fill(`${contact}@example.org`);
    await tenants.field("Tenant Org Value").fill("first-org");
    await tenants.resetPassword.uncheck();
    await tenants.submit();

    await expect(tenants.heading).toHaveText("Report: Add a Tenant");
    await expect(
      tenants.message(`Tenant ${name} created successfully`),
    ).toBeVisible();
    await expect(tenants.results.filter({ hasText: /FAIL|ABORT/ })).toHaveCount(
      0,
    );
    expect(await exported("portlet-definition", logo)).toContain(
      `<title>${name} Logo</title>`,
    );
    expect(await exportedAccount(admin, contact)).toContain(
      `<value>${contact}@example.org</value>`,
    );
    expect(await exported("pags-group", `${name} Members`)).toContain(
      "first-org",
    );

    await tenants.done();
    const row = tenants.tenant(name);
    await expect(row).toContainText(fname);
    await expect(
      row.getByRole("link", { name: contact, exact: true }),
    ).toHaveAttribute("href", `mailto:${contact}@example.org`);

    await tenants.openDetails(name);
    await expect(tenants.heading).toHaveText(`Tenant Details: ${name}`);
    await expect(tenants.field("Admin Contact Username:")).toHaveValue(contact);
    await expect(tenants.field("Tenant Org Value")).toHaveValue("first-org");
    await tenants.field("Tenant Org Value").fill("");
    await tenants.update();
    await expect(tenants.problem(REQUIRED_ORG)).toBeVisible();
    await tenants.field("Tenant Org Value").fill("second-org");
    await tenants.update();
    await expect(tenants.heading).toHaveText("Report: Update Attributes");
    await expect(
      tenants.message(`Tenant ${name} updated successfully`),
    ).toBeVisible();
    expect(await exported("pags-group", `${name} Members`)).toContain(
      "second-org",
    );
    await tenants.done();

    expect(await tenants.remove(name, "dismiss")).toBe(
      `Are you sure you want to delete tenant ${name} and all its data?`,
    );
    await expect(row).toBeVisible();
    await tenants.remove(name, "accept");
    await expect(tenants.heading).toHaveText("Report: Remove tenant");
    await expect(
      tenants.message(`Tenant ${name} was successfully removed`),
    ).toBeVisible();
    // The defect above
    await expect(
      tenants.message("Unable to delete the following entities"),
    ).toBeVisible();
    await tenants.done();
    await expect(row).toHaveCount(0);
    expect(await exported("portlet-definition", logo)).not.toContain(
      `<title>${name} Logo</title>`,
    );
  });

  test("asks again for what is missing and keeps the rest", async ({
    page,
  }) => {
    const tenants = await TenantManagerPage.open(page);
    await tenants.add();
    await tenants.field("Name:").fill("abc");
    await tenants.field("Admin Contact Email:").fill("someone@example.org");
    await tenants.submit();

    await expect(tenants.heading).toHaveText("Add a Tenant");
    await expect(
      tenants.problem(
        "Enter tenant name (5 to 32 letters, digits or spaces, in any language)",
      ),
    ).toBeVisible();
    await expect(tenants.problem(REQUIRED_USERNAME)).toBeVisible();
    await expect(tenants.problem(REQUIRED_ORG)).toBeVisible();
    await expect(tenants.field("Name:")).toHaveValue("abc");
    await expect(tenants.field("Admin Contact Email:")).toHaveValue(
      "someone@example.org",
    );

    await tenants.cancel();
    await expect(tenants.tenant("abc")).toHaveCount(0);
  });
});
