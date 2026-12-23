import { test, expect } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaUrl } from "../utils/ux-general-utils";
import { reportData, StatisticsPage } from "./pages/statistics.page";

/*
 * What Statistics does today (StatisticsPortletController and a controller for
 * each report): it lists the reports, and a report counts events of the portal
 * for each interval between two dates. ADR 0012 in uPortal maps it to a
 * server-rendered admin page.
 *
 * Known defects, both since the framework upgrades of 6.0:
 * - No report can be opened. reportGraph.jsp uses the commandName attribute,
 *   which Spring 5 removed.
 * - The data for the chart can't be written as JSON, because its dates are
 *   java.time objects. The CSV table of the same data works.
 * The two tests marked as defects have to change when these are fixed.
 *
 * Not covered: the charts, which Google's chart library draws, and the
 * columns for each group. A new portal knows its groups only once it has
 * counted its events, about a minute after it starts, so the tests check the
 * days only.
 */
const REPORTS = [
  "Concurrent Users",
  "Login Totals",
  "Portlets Added to Layouts",
  "Portlets Deleted from Layouts",
  "Total Portlet Execution Invocations",
  "Portlets Moved to Layouts",
  "Total Tab Renders",
];
const THREE_DAYS = {
  start: "03/01/2026",
  end: "03/03/2026",
  interval: "DAY",
};
const ONE_ROW_A_DAY =
  /^"Date"[^\n]*\n2026-03-01,[^\n]*\n2026-03-02,[^\n]*\n2026-03-03,/;
const LOGINS = { ...THREE_DAYS, totalLogins: "true", uniqueLogins: "true" };

test.describe("Statistics", () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUrl(page, config.users.admin);
  });

  test("lists the reports", async ({ page }) => {
    const statistics = await StatisticsPage.open(page);
    await expect(statistics.reports).toHaveText(REPORTS);
  });

  test("can't open any report (defect)", async ({ page }) => {
    test.setTimeout(90_000);
    for (const report of REPORTS) {
      const statistics = await StatisticsPage.open(page);
      await statistics.openReport(report);
      await expect(statistics.error, report).toBeVisible();
      await expect(statistics.startDate, report).toHaveCount(0);
    }
  });

  test("gives the logins of each day as a table", async ({ page }) => {
    const response = await reportData(page, "logins", LOGINS, "csv");
    expect(response.status()).toBe(200);
    expect(await response.text()).toMatch(ONE_ROW_A_DAY);
  });

  test("gives the executions of a portlet as a table", async ({ page }) => {
    const response = await reportData(
      page,
      "portletExecutions",
      { ...THREE_DAYS, portlets: "calendar", executionTypeNames: "RENDER" },
      "csv",
    );
    expect(response.status()).toBe(200);
    expect(await response.text()).toMatch(ONE_ROW_A_DAY);
  });

  test("can't give the data for the chart (defect)", async ({ page }) => {
    const response = await reportData(page, "logins", LOGINS);
    expect(response.status()).toBe(503);
  });
});
