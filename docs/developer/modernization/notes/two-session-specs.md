# Two-session specs (test/two-session-specs)

## Report

Status on 2026-12-05: specs written, run locally and pushed. The branch's CI runs leave the red
specs out. None has finished yet. Local portal: uPortal `feat/uportal-6` at `f3c9d787` (the CI artifact
`uportal-m2-f3c9d787...`, version 5.17.10-SNAPSHOT), uPortal-start `56c8c36`, HSQLDB, JDK 11,
Chromium 1243, retries 0.

* `tests/ux/utils/two-sessions.ts`: `raceTwoSessions()` runs a flow in two browsers of one user,
  or in two tabs of one browser. Both sides start together once both are prepared. With `hold`,
  a chosen request of one side waits until the other side is done. It repeats for `TWO_SESSION_ROUNDS`
  rounds (default 3) and fails naming the round and each value that differed.
* MOD-I439 was reproduced on every round by `sign-in-session-race.red.spec.ts` (evidence below).
  The coordinator chose the fix session's spec for the same race (`tests/ux/smoke/sign-in-race.spec.ts`
  on the uPortal-start branch `fix/sign-in-session-race`), so this branch deleted its own. The
  helper keeps `hold` and `staleCookie`, which the brief asked for, though no spec here uses them
  now.
* Review (reviewer session, at `3988582`): CI proof of the landable set, which the
  `RUN_RED_SPECS` switch gives, since this branch's runs now leave the red specs out. Also done:
  a race's prepare now waits for the page and reads the CSRF token (`readyToRace`), so both
  requests leave right after the start; the race on window states returns both portlets after each
  round; the preference reset checks its two saves; `raceTwoSessions` counts as an assertion for
  ESLint; the own user `stale` is gone.
* Red spec for a fault still open: `tests/ux/smoke/two-session-layout-lost-edits.red.spec.ts` (an
  edit made in one session is lost when another session of the user saves its layout). The
  logout-page-load race that broke a half-sent page off is fixed (MOD-I772), so its spec
  `tests/ux/auth/logout-page-load-race.spec.ts` is a normal spec again. Renaming a tab lost that
  way answered 500 until MOD-I533. Its spec, `two-session-tab-rename.spec.ts`, runs in CI.
* A `*.red.spec.ts` file runs only with `RUN_RED_SPECS` set: `uportal-pw.config.ts` leaves them
  out otherwise, so CI doesn't run them by default.
* The landable specs pass 20 rounds each with retries 0. Together, at 3 rounds, they add about
  2 minutes of worker time.
* Not done yet: a known, fixed race shown red with its fix reverted. The proposal is to revert
  the MOD-I391 fix in a uPortal branch and run Integration against it (below).

## The specs

| Spec | Sessions | Race | Result on the tip | 20 rounds |
| --- | --- | --- | --- | --- |
| `auth/sign-in-session-race.red.spec.ts` (deleted), right password | 2 tabs | The login page's `layout.json` held with the guest session id; the other tab signs in; the request then goes on | Red, round 1: the browser gets a new guest session, the user is a guest after a reload | Red |
| `auth/sign-in-session-race.red.spec.ts` (deleted), wrong password | 2 tabs | The same, with a refused sign-in | Red, round 1: the browser loses the refused sign-in's session | Red |
| `auth/two-session-auth.spec.ts`, two sign-ins | 2 browsers | `/Login` in both at once | Passes | 20 of 20 |
| `auth/two-session-auth.spec.ts`, logout and page load | 2 browsers | `/Logout` in one while the other loads Welcome | Passes | 20 of 20 |
| `auth/logout-page-load-race.spec.ts` | 2 tabs | `/Logout` in one tab while the other loads Welcome | Passes: MOD-I553 sends an overlapping load to the portal home before anything is sent, and MOD-I772 lets a half-sent page finish without the portlets that had not rendered | 40 of 40 in Chromium |
| `smoke/two-session-layout.spec.ts`, add and move | 2 browsers | `addPortlet` in one while the other moves My Drives above Calendar | Passes | 20 of 20 |
| `smoke/two-session-layout.spec.ts`, two tab adds | 2 browsers | `addTab` in both at once | Passes | 20 of 20 |
| `smoke/two-session-layout-lost-edits.red.spec.ts` | 2 browsers | The same edits, plus removing the portlet and moving it back, where a new sign-in must see every edit | Red, round 1 | Red |
| `smoke/two-session-tab-rename.spec.ts` | 2 browsers | A tab added in each browser, a new sign-in, then each browser renames the tab it added: 200 for a saved tab, 4xx and an unchanged layout for a lost one | Passes: MOD-I533 fixed the 500, the lost tab's rename answers 400 | 10 of 10 |
| `smoke/two-session-preferences.spec.ts`, language and background | 2 browsers | `PUT` locale in one, `PUT` background in the other | Passes | 20 of 20 |
| `smoke/two-session-preferences.spec.ts`, two languages | 2 browsers | `PUT` fr_FR and es_ES at once | Passes | 20 of 20 |
| `smoke/two-session-preferences.spec.ts`, the same language | 2 browsers | `PUT` fr_FR in both at once (MOD-I391) | Passes | 20 of 20 |
| `smoke/two-session-window-state.spec.ts` | 2 browsers | Calendar minimized in one and Bookmarks in the other, then Return to dashboard in each | Passes | 20 of 20 |

Each spec signs in as a user of its own, one per worker slot, added to `own-users.ts`:
`pairsignin`, `pairlogout`, `pairlayout`, `pairtabs`, `pairprefs` and `pairwindow`.
`global-setup.ts` imports and signs in each of them, as for the other own users. A run with
2 workers passed all landable specs together.

## Held requests

`hold` installs a route on the held side's browser context. The first request that
`hold.accepts` matches is kept in the browser, the other side's act runs to its end, and then the
request goes on. With `staleCookie`, the request goes on with the session id it had when it was
held, as a request the browser had already sent would.

Chromium ignores a `Cookie` header given to `route.continue()`. The first version of the
MOD-I439 spec passed on the tip for that reason. The held request went out with the new session's
cookie, which the portal knew, so its response didn't set a cookie. The helper now sends a stale request from
Node with `route.fetch()` and the old cookie and hands its response to the browser with
`route.fulfill()`, `Set-Cookie` included.

For two tabs of one browser, the helper prepares the first tab and then the second. Preparing
both together on a new browser made both run the portal's first-visit cookie check
(`/Login`, `/api/cookiecheck`, `/Login`) together, and one tab ended up without the Sign
In button. That is another race of the same kind, not covered by a spec yet.

## MOD-I439: evidence

The spec's failure on the tip, right password:

```text
Round 1 of 3 (sign-in, stale layout request) differed:
  session in the browser: expected "49DFCDAC...", got "AD96F45E..."
  session the held request set: expected "", got "AD96F45E..."
  signed in after a reload: expected true, got false
```

and wrong password:

```text
Round 1 of 3 (refused sign-in, stale layout request) differed:
  session in the browser: expected "2C9F1062...", got "090E0F65..."
  session the held request set: expected "", got "090E0F65..."
```

It is the guest's background request that starts the new session. With the session id of a
session that `/Login` has ended, `curl` gets these answers:

| Request | Answer |
| --- | --- |
| `GET /api/v4-3/dlm/layout.json` | 200, `Set-Cookie: JSESSIONID=<new>; Path=/` |
| `GET /api/portletList` | 200, `Set-Cookie: JSESSIONID=<new>; Path=/` |
| `GET /api/v6-0/messages` | 400, no cookie |
| `GET /f/welcome/normal/render.uP` | 302 to `/Login?refUrl=...`, no cookie |

Without forced timing, 10 refused sign-ins through the login form all showed "Invalid username
or password". In each, the login page's background requests (`layout.json`, the emergency alert
action, `/api/v6-0/messages`, `/api/portletList`) finished before the form was sent, and none
set a cookie. So the CI failure of `reset-password.spec.ts:134` needs the form to be sent while
one of them is still in flight. The refused sign-in also starts two sessions (below).

## Finding: a refused sign-in starts two sessions

From the diagnostic run (the response of each request, the first 8 characters of the session
id the request sent, and the session id its `Set-Cookie` gave):

```text
974ms  POST /uPortal/Login                        302  sent=F6E16B2B  set=853A7A5B
979ms  GET  /uPortal/p/login                      302  sent=853A7A5B  set=87D664DC
1015ms GET  /uPortal/p/login.ctf1/max/render.uP   200  sent=87D664DC  set=
```

The refused `POST /Login` ends the guest session and starts session `853A7A5B`. The redirect to
`/p/login`, sent with that session, gets yet another one, `87D664DC`, and the login form with
"Invalid username or password" renders in it. Round 10 shows the same: `CEC2B5F2`, then
`DCE39E14`.

## Finding: lost layout edits across two sessions

Each session caches a copy of the user's layout and saves the whole copy. With two sessions
of one user (`curl`, two cookie jars), and no overlap in time:

1. Session A: `addPortlet` what-is-uportal, 200, "Added new portlet".
2. Session B: `movePortlet` My Drives above Calendar, 200.
3. A new sign-in sees the move and not the added portlet.

With a sign-in between steps 1 and 2, the layout keeps both edits, since every sign-in makes the user's
other sessions reload the layout. A tab added in each session is lost the same way. Renaming the
lost tab in the session that added it then answers HTTP 500. All 6 such renames in portal.log
failed the same way: `NullPointerException` at
`TransientUserLayoutManagerWrapper.canUpdateNode(TransientUserLayoutManagerWrapper.java:228)`,
called from `UpdatePreferencesServlet.renameTab(UpdatePreferencesServlet.java:1156)`. Removing a
lost tab fails another way: `PortalException: Element with ID="s3" doesn't exist for
e2e-pairtabs-0`, from `DistributedLayoutManager.getNode` through `canDeleteNode`. The layout save lock doesn't change this, since the
saves don't overlap. `two-session-layout-lost-edits.red.spec.ts` expects the layout to keep
every edit, and `two-session-tab-rename.spec.ts` accepts a refusal for the lost tab. The
first is red on every round. `two-session-layout.spec.ts` checks what holds today. Both saves answer
200. The saved layout keeps at least one of the edits and changes nothing else, and the added
portlet appears at most once.

On the tip, `DistributedLayoutManager.saveUserLayout()` passes the session's whole layout
`Document` to `IUserLayoutStore.setUserLayout` (read with `javap` from the
`uPortal-layout-impl` jar of `f3c9d787`). Whether 5.17.9 does the same isn't checked yet. Maven
Central refused the 5.17.9 jar with 429, and this session can't read uPortal's source.

Owner's decision of 2026-12-05: keep the lost edits as they are (the later save replaces the
earlier one, as the spec records) and fix only the 500 on a rename of a lost tab. That fix is on
uPortal `fix/layout-rename-missing-node`. The lost-edits spec is kept red as a record of the
behaviour. The rename spec expects 4xx and an unchanged layout for the lost tab, and is red until
the fix is merged.

## Finding: HTTP 500 from a page render during a logout

A browser is signed in with two tabs open. One tab opens `/Logout` while the other opens
`/f/welcome/normal/render.uP`. The page load answered 500 in round 2, round 5 and round 1 of
three runs (and a fourth run hung in round 3, below):

```text
ERROR [http-nio-8080-exec-8-e2e-pairlogout-0] o.a.p.rendering.xslt.XSLTComponent - XSLT transformation error
javax.xml.transform.TransformerException: No parent IPortletEntity found for id '60_u15l1n110_72' from portlet window id: 60_u15l1n110_72
WARN  ... o.a.p.p.r.PortletExecutionManager - Portlet worker started but never retrieved for PortletWindow [portletWindowId=41_u25l1n110_13, ... userId=13, ... fname=dynamic-respondr-skin ...]
ERROR [http-nio-8080-exec-8] o.a.p.web.ExceptionLoggingFilter - uPortal: unhandled exception 'Request processing failed; nested exception is java.lang.RuntimeException: Failed to transform document' for URL=/uPortal/f/welcome/normal/render.uP, user=null
```

The render started as the user and lost the session's portlet entities halfway. In this
database user 13 is `guest`, user 25 is the fragment owner `non-tenant-lo`, user 72 is
`e2e-pairlogout-0`, and portlet 41 is `dynamic-respondr-skin`. So the warning's window is the
guest's skin portlet: once the logout ended the session, the rest of the render ran as the guest.
The answer was the 500 error page. The earlier fix `309ca35b63` ("keep a logged-out user's
instance out of a new session"), which is in `f3c9d787`, covers a different case.

In one 20-round run, round 3's page load never fired its `load` event, and the test ran out of
time. Every request of that round finished on the portal, and a thread dump of Tomcat showed no
stuck request thread. The page loads a stylesheet from `fonts.googleapis.com` through this
sandbox's proxy, so the hang is likely this sandbox's network, not the portal. The next
20-round run stopped at round 1 on the 500, so it doesn't show whether the hang comes back.

## Run time and where to run

Seconds per round from the 20-round runs (local, one worker), and seconds per test at the
default 3 rounds from a run of all landable specs with 2 workers (sign-ins and setup included):

| Spec | Per round | At 3 rounds |
| --- | --- | --- |
| Two sign-ins | 4 | 15 |
| Logout and page load, 2 browsers | 4 | 13 |
| Layout: add and move | 3.3 | 15 |
| Layout: two tab adds | 3.3 | 15 |
| Preferences, each of 3 | 3.6 | 10 to 14 |
| Window state in each browser | 7.8 with its cleanup | 34 |

Proposal:

* Topic profile (workstream push): the landable specs at the default 3 rounds, about 2 minutes of
  worker time in each Playwright job, 1.5 minutes of wall time with 2 workers.
* Staging and nightly: `TWO_SESSION_ROUNDS=20` in a job of its own that runs only these files,
  about 12 minutes of worker time, off the critical path, as the coordinator chose.
* The red specs run only with `RUN_RED_SPECS` set: in the fix session's runs, and on a branch
  with a fix.

## A fixed race shown red (to do)

Local proof isn't possible here, since this session can't build uPortal. The coordinator makes a
proof pair: uPortal `test/two-session-red-proof` with `4c2e0a254f` reverted, run against these
specs. Proposed: a uPortal branch with `fix(i18n): save one user's language from two sessions in turn`
(MOD-I391) reverted. Before that fix, `RDBMLocaleStoreConcurrencyTest` failed on HSQLDB,
PostgreSQL and MariaDB when the same language was saved twice at once. "the same language in each
browser" in `two-session-preferences.spec.ts` should then answer 500 on some rounds. The overlap
in the browser isn't forced, so the run should use `TWO_SESSION_ROUNDS=20` for that file. Asked of
the coordinator. The layout save lock is a worse choice: the layout specs that would show it are
red on the tip for the lost-edits reason.

## Blocked

* The git identity was refused by this session's permission check at first. The owner allowed
  it later, and the commits were made then.
* Maven Central answered 429 for most of an hour. The local build got through with single-worker
  Gradle runs, each resolving more before the next 429.

## Proposed log rows

| Row | Text |
| --- | --- |
| MOD-I553 | A page request that overlaps a logout of the same session answered 500, while canonicalizing the URL ("No layout node exists for id ...") or in the theme's XSLT ("No parent IPortletEntity found ..."). `SignOutDuringRenderFilter` now sends it to the portal home before anything is sent. If part of the page was already sent a redirect is no longer possible; MOD-I772 lets the page finish without the portlets that had not rendered, instead of breaking off. With Redis sessions the sign-out isn't seen across requests, so the 500 remains there. Spec `tests/ux/auth/logout-page-load-race.spec.ts`. |
| MOD-I554 | A layout edit made in one session is lost when another session of the same user saves its own copy later, without any overlap. Spec `tests/ux/smoke/two-session-layout-lost-edits.red.spec.ts`. |
| MOD-I555 | Renaming a tab that its session added answered 500 (a `NullPointerException` in `TransientUserLayoutManagerWrapper.canUpdateNode`) after another session of the user saved its layout without the tab. Fixed by MOD-I533; the rename now answers 400. Spec `tests/ux/smoke/two-session-tab-rename.spec.ts`. |
| MOD-I556 | A refused sign-in starts two sessions: one at `POST /Login` and another at the redirect to `/p/login`. There is no spec for it yet. |
| MOD-I557 | When the first portal page of a new browser opens in a pair of tabs at once, the tabs both run the first-visit cookie check, and one can end up without the Sign In button. No spec yet. |
| MOD-I439 (update) | Reproduced on every round by a held-request spec (since replaced by the fix session's spec): the stale `layout.json` answers with a new guest session's cookie. `/api/portletList` does the same. |
