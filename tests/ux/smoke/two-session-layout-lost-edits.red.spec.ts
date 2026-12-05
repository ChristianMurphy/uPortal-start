import { test, expect } from "@playwright/test";
import { loginViaUrl } from "../utils/ux-general-utils";
import { ownUser } from "../utils/own-users";
import { raceRounds, raceTwoSessions } from "../utils/two-sessions";
import {
  ADDED,
  ANCHOR,
  MOVED,
  Tab,
  byName,
  freshTabs,
  layoutAction,
  names,
  restoreLayout,
  shape,
} from "../utils/layout-api";

/*
 * Two layout edits of one user from two browsers, where a new sign-in must
 * see both edits (two-sessions.ts). Red on the integration tip: each session
 * saves its own whole copy of the layout, so the later save drops what the
 * other session changed, even when the two edits don't overlap in time (see
 * docs/developer/modernization/notes/two-session-specs.md). In a file of its
 * own so that the other two-session specs can land without it;
 * two-session-layout.spec.ts checks what holds today.
 *
 * Each test signs in as a user of its own (own-users.ts), whose only tab is
 * Welcome with Bookmarks, Calendar and My Drives.
 */

test.describe("Two layout edits of one user at once", () => {
  test("add a portlet in one browser while the other moves one, then remove it while the other moves it back", async ({
    browser,
    playwright,
  }) => {
    const user = ownUser("pairlayout");
    const newRequest = async () => playwright.request.newContext();
    const start = await freshTabs(newRequest, user);
    const welcome = start[0];
    expect(
      welcome.portlets.filter((fname) => fname === ANCHOR || fname === MOVED),
      "the user's Welcome tab",
    ).toEqual([ANCHOR, MOVED]);
    const movedAbove = (tabs: Tab[]): boolean => {
      const portlets = tabs[0]?.portlets ?? [];
      return portlets.indexOf(MOVED) < portlets.indexOf(ANCHOR);
    };

    await raceTwoSessions(browser, {
      title: "add and move, then remove and move back",
      rounds: raceRounds(3),
      roundSeconds: 25,
      prepare: async ({ page }) => loginViaUrl(page, user),
      act: [
        async ({ page }) => {
          await layoutAction(page, {
            action: "addPortlet",
            fname: ADDED,
            tabName: welcome.name,
          });
        },
        async ({ page }) => {
          await layoutAction(page, {
            action: "movePortlet",
            sourceID: welcome.ids[MOVED],
            elementID: welcome.ids[ANCHOR],
            method: "insertBefore",
          });
        },
      ],
      check: async (sessions) => {
        const afterFirst = await freshTabs(newRequest, user);
        // The second half: remove the added portlet and move My Drives back,
        // each in its own browser again
        const added = afterFirst[0]?.ids[ADDED] ?? "";
        await Promise.all([
          added === ""
            ? Promise.resolve({})
            : layoutAction(sessions[0].page, {
                action: "removeElement",
                elementID: added,
              }),
          layoutAction(sessions[1].page, {
            action: "movePortlet",
            sourceID: welcome.ids[ANCHOR],
            elementID: welcome.ids[MOVED],
            method: "insertBefore",
          }),
        ]);
        const afterSecond = await freshTabs(newRequest, user);
        return {
          expected: {
            "after add and move": {
              [welcome.name]: [...welcome.portlets, ADDED].sort(byName),
            },
            "My Drives above Calendar after add and move": true,
            "after remove and move back": shape(start),
          },
          actual: {
            "after add and move": Object.fromEntries(
              afterFirst.map((tab) => [
                tab.name,
                [...tab.portlets].sort(byName),
              ]),
            ),
            "My Drives above Calendar after add and move":
              movedAbove(afterFirst),
            "after remove and move back": shape(afterSecond),
          },
        };
      },
      cleanup: async () => restoreLayout(newRequest, user),
    });
  });

  test("add a tab in each browser, then rename each", async ({
    browser,
    playwright,
  }) => {
    const user = ownUser("pairtabs");
    const newRequest = async () => playwright.request.newContext();
    const before = await freshTabs(newRequest, user);

    await raceTwoSessions(browser, {
      title: "two tab adds, then two renames",
      rounds: raceRounds(3),
      roundSeconds: 25,
      prepare: async ({ page }) => loginViaUrl(page, user),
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
        const ids = results.map(String);
        const afterAdd = await freshTabs(newRequest, user);
        await Promise.all(
          sessions.map(async ({ page, index }) =>
            layoutAction(page, {
              action: "renameTab",
              tabId: ids[index],
              tabName: `Pair ${index === 0 ? "A" : "B"}${round} renamed`,
            }),
          ),
        );
        const afterRename = await freshTabs(newRequest, user);
        const beforeNames = names(before);
        return {
          expected: {
            "tabs after two adds": [
              ...beforeNames,
              `Pair A${round}`,
              `Pair B${round}`,
            ].sort(byName),
            "tabs after two renames": [
              ...beforeNames,
              `Pair A${round} renamed`,
              `Pair B${round} renamed`,
            ].sort(byName),
          },
          actual: {
            "tabs after two adds": names(afterAdd),
            "tabs after two renames": names(afterRename),
          },
        };
      },
      cleanup: async () => restoreLayout(newRequest, user),
    });
  });
});
