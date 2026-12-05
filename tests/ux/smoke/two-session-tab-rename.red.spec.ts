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
  freshTabs,
  layoutAction,
  restoreLayout,
} from "../utils/layout-api";

/*
 * Renaming a tab that its own session has just added (two-sessions.ts). Two
 * browsers of one user each add a tab at once, a new sign-in of the user
 * follows, and then each browser renames the tab it added. Both renames must
 * answer 200.
 *
 * Red on the integration tip: the other session's later save drops the tab
 * from the saved layout (two-session-layout-lost-edits.red.spec.ts), and the
 * session that added it then answers 500 to the rename, with "Element with
 * ID=... doesn't exist" in portal.log. CI runs it only with RUN_RED_SPECS set
 * (uportal-pw.config.ts).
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
        await freshTabs(newRequest, user);
        const statuses = await Promise.all(
          sessions.map(async (session) =>
            rename(
              session,
              String(results[session.index]),
              `Pair ${session.index === 0 ? "A" : "B"}${round} renamed`,
            ),
          ),
        );
        return {
          expected: { "rename in the first": 200, "rename in the second": 200 },
          actual: {
            "rename in the first": statuses[0],
            "rename in the second": statuses[1],
          },
        };
      },
      cleanup: async () => restoreLayout(newRequest, user),
    });
  });
});
