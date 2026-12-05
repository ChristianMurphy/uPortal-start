import { test, expect, Request } from "@playwright/test";
import { config } from "../../general-config";
import {
  expectLoginRefused,
  openLoginForm,
  submitLoginForm,
  waitForPortalRequestsToSettle,
} from "../utils/ux-general-utils";
import { ownUser } from "../utils/own-users";
import {
  portalSession,
  raceRounds,
  raceTwoSessions,
  Session,
} from "../utils/two-sessions";

/*
 * MOD-I439, open: a sign-in while a request of the old session is in flight.
 *
 * Every /Login ends the session and starts a new one. A request that the
 * browser sent before with the old session id reaches the portal after
 * that, gets a new guest session and sets its cookie, and the browser keeps
 * whichever cookie arrives last. With the right password the user is a guest
 * again right after signing in; after a refused sign-in the browser has lost
 * the session that holds the error. The login page starts such requests
 * itself (/api/v4-3/dlm/layout.json among them).
 *
 * The spec makes the order certain. Two tabs of one browser share the
 * session: the first loads the login page and its layout request is held
 * with the cookie it was sent with, the second signs in, and then the held
 * request goes on. Afterwards the browser must still have the session the
 * sign-in started, and the second tab must still show the user signed in.
 *
 * With the fix (uPortal, fix/sign-in-session-race), a request with the
 * ended session's id gets 409 and no cookie when it is an XHR, as the held
 * layout request is, and one redirect when it is a page load. The browser
 * keeps the session that /Login started: "session the held request set" is
 * then "" and "signed in after a reload" is true.
 *
 * Red until that fix lands. The fix session's spec on uPortal-start
 * fix/sign-in-session-race (tests/ux/smoke/sign-in-race.spec.ts) forces the
 * same race with context.request. CI runs a *.red.spec.ts only with
 * RUN_RED_SPECS set (uportal-pw.config.ts).
 */
const STALE = "the login page's request for /api/v4-3/dlm/layout.json";

function isLayoutRequest(request: Request): boolean {
  return new URL(request.url()).pathname.endsWith("/api/v4-3/dlm/layout.json");
}

/** Both tabs on the login form, as a guest of one session. */
async function onLoginForm(session: Session): Promise<void> {
  if (session.index === 1) {
    await session.page.goto(config.url);
    await openLoginForm(session.page);
  } else {
    await session.page.goto(config.url);
  }
  await waitForPortalRequestsToSettle(session.page);
}

/** The first tab loads the login page again, which sends the layout request. */
async function reloadLoginPage(session: Session): Promise<void> {
  await session.page.goto(`${config.url}p/login`);
}

test.describe("Sign-in while a request of the old session is in flight (MOD-I439)", () => {
  test.skip(config.authMode !== "local", "local login only");

  test("with the right password the user stays signed in", async ({
    browser,
  }) => {
    const user = ownUser("stale");
    await raceTwoSessions(browser, {
      title: "sign-in, stale layout request",
      rounds: raceRounds(3),
      sameBrowser: true,
      prepare: onLoginForm,
      hold: {
        session: 0,
        description: STALE,
        accepts: isLayoutRequest,
        staleCookie: true,
      },
      act: [
        reloadLoginPage,
        async ({ page, context }) => {
          await submitLoginForm(page, user.username, user.password);
          await expect(page.locator("div.user-name")).toContainText(
            user.displayName,
          );
          return portalSession(context);
        },
      ],
      check: async ([, second], { results, held }) => {
        const session = await portalSession(second.context);
        await second.page.reload();
        const shown = await second.page.locator("div.user-name").count();
        return {
          expected: {
            "session in the browser": results[1],
            "session the held request set": "",
            "signed in after a reload": true,
          },
          actual: {
            "session in the browser": session,
            "session the held request set": held?.setSession,
            "signed in after a reload": shown > 0,
          },
        };
      },
      cleanup: async ([, second]) => {
        await second.page.goto(`${config.url}Logout`);
      },
    });
  });

  test("a refused sign-in keeps the session that shows why", async ({
    browser,
  }) => {
    const user = ownUser("stale");
    await raceTwoSessions(browser, {
      title: "refused sign-in, stale layout request",
      rounds: raceRounds(3),
      sameBrowser: true,
      prepare: onLoginForm,
      hold: {
        session: 0,
        description: STALE,
        accepts: isLayoutRequest,
        staleCookie: true,
      },
      act: [
        reloadLoginPage,
        async ({ page, context }) => {
          await submitLoginForm(page, user.username, `${user.password}-wrong`);
          await expectLoginRefused(page);
          return portalSession(context);
        },
      ],
      check: async ([, second], { results, held }) => ({
        expected: {
          "session in the browser": results[1],
          "session the held request set": "",
        },
        actual: {
          "session in the browser": await portalSession(second.context),
          "session the held request set": held?.setSession,
        },
      }),
    });
  });
});
