import { test } from "@playwright/test";
import {
  loginViaUrl,
  sessionCsrfHeaders,
  waitForPortalRequestsToSettle,
} from "../utils/ux-general-utils";
import { ownUser } from "../utils/own-users";
import {
  raceRounds,
  raceTwoSessions,
  readyToRace,
  Session,
} from "../utils/two-sessions";
import {
  LAYOUT_API,
  byName,
  freshTabs,
  layoutAction,
  restoreLayout,
} from "../utils/layout-api";

/*
 * Renaming a tab that its own session has just added (two-sessions.ts). Two
 * browsers of one user each add a tab at once, a new sign-in of the user
 * follows, and then each browser renames the tab it added. The other
 * session's save may have dropped one of the tabs, which is kept on purpose
 * (two-session-layout-lost-edits.red.spec.ts). A rename of a tab that is
 * still saved answers 200 and renames it. A rename of a tab that is gone
 * must answer 4xx and leave the layout as it was.
 *
 * Red on the integration tip: the rename of the lost tab answers 500, from a
 * NullPointerException in TransientUserLayoutManagerWrapper.canUpdateNode. The fix is on uPortal
 * fix/layout-rename-missing-node (owner decision 2026-12-05). CI runs it
 * only with RUN_RED_SPECS set (uportal-pw.config.ts).
 */
async function rename(
  { page }: Session,
  tabId: string,
  tabName: string,
): Promise<number> {
  await waitForPortalRequestsToSettle(page);
  const response = await page.request.post<unknown>(LAYOUT_API, {
    form: { action: "renameTab", tabId, tabName },
    headers: await sessionCsrfHeaders(page.request),
  });
  return response.status();
}

test.describe("Two sessions of one user rename the tabs they added", () => {
  test("each browser renames its own new tab", async ({
    browser,
    playwright,
  }) => {
    const user = ownUser("pairtabs");
    const newRequest = async () => playwright.request.newContext();
    await restoreLayout(newRequest, user);

    await raceTwoSessions(browser, {
      title: "two tab adds, then two renames",
      rounds: raceRounds(3),
      roundSeconds: 20,
      prepare: async (session) => {
        await loginViaUrl(session.page, user);
        await readyToRace(session);
      },
      act: [
        async ({ page }, round) => {
          const { tabId } = await layoutAction(page, {
            action: "addTab",
            tabName: `Pair A${round}`,
            "widths[]": "100",
          });
          return tabId ?? "";
        },
        async ({ page }, round) => {
          const { tabId } = await layoutAction(page, {
            action: "addTab",
            tabName: `Pair B${round}`,
            "widths[]": "100",
          });
          return tabId ?? "";
        },
      ],
      check: async (sessions, { round, results }) => {
        // A new sign-in makes the user's other sessions load the saved layout
        const saved = await freshTabs(newRequest, user);
        const savedIds = new Set(saved.map((tab) => tab.id));
        const newName = (index: number): string =>
          `Pair ${index === 0 ? "A" : "B"}${round} renamed`;
        const statuses = await Promise.all(
          sessions.map(async (session) =>
            rename(
              session,
              String(results[session.index]),
              newName(session.index),
            ),
          ),
        );
        const after = await freshTabs(newRequest, user);
        const expected: Record<string, unknown> = {};
        const actual: Record<string, unknown> = {};
        for (const { index, name } of sessions) {
          const kept = savedIds.has(String(results[index]));
          expected[`rename in the ${name}`] = kept ? 200 : "4xx";
          actual[`rename in the ${name}`] =
            !kept && statuses[index] >= 400 && statuses[index] < 500
              ? "4xx"
              : statuses[index];
        }
        // Each saved tab renamed by its session, and nothing else changed
        expected["tabs after the renames"] = saved
          .map((tab) => {
            const index = results.indexOf(tab.id);
            return index === -1 ? tab.name : newName(index);
          })
          .sort(byName);
        actual["tabs after the renames"] = after
          .map((tab) => tab.name)
          .sort(byName);
        return { expected, actual };
      },
      cleanup: async () => restoreLayout(newRequest, user),
    });
  });
});
