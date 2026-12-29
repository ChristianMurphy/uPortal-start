# Tests with sessions in Redis and Valkey

`docs/redis-sessions.md` says how to run them and what they cover. This note has the evidence.

## Local runs

The servers are Valkey 9.2.2 and Redis 7.2.17. Both have the BSD 3-clause license, which the ASF allows
(Category A). Redis 7.4 and later have not: their licenses (RSAL, SSPL, AGPL) are in Category X. Most of
the runs before the final ones used Redis 8.12.2, also those with something broken on purpose.

All runs were on HSQLDB with JDK 21 and Chromium revision 1243, on uPortal `43a0700b3e` with the
fixes of this branch.

| Run | Result |
| --- | --- |
| `run.sh valkey`, every part | Passed in 21 minutes, every test on its first try |
| `run.sh redis`, every part | Passed in 22 minutes, every test on its first try. It ran before the last changes to how the portal checks the settings of Redis. |
| `AUTH_MODE=cas run.sh valkey core`, as on a push | Passed in 2 minutes |
| `pluto-testsuite.spec.ts` with Redis 8.12.2 | 40 passed, and the two "External Application Scoped Attribute Test" failed as expected |

The workflow itself hasn't run. actionlint and zizmor pass.

## Broken on purpose

Each row is a change to uPortal that was built, deployed and taken back. "Fault" gives the LOG row
that the change brings back.

| Change | Fault | Test that failed |
| --- | --- | --- |
| The session isn't deleted at the sign-out | | "gone after the sign-out" |
| The registry as it was before this branch | MOD-I769 | "a portlet's settings", 7 of 7 runs |
| A layout change doesn't keep the layout it starts with | MOD-I770 | "new tabs are kept" |
| The guest's language isn't read from the session | MOD-I771 | "a guest's language" |
| A changed portlet window isn't stored again | MOD-I733 | "two requests at once", and the test after the restart |
| Each request writes back every attribute (`SaveMode.ALWAYS`) | | "two requests at once" |
| The time limit isn't stored | | "ends after its time limit" |
| A limit of -1 goes to Redis as it is | MOD-I707 | "without a time limit" |
| The last access isn't stored | | "starts the time limit again" |
| Without `ConcurrentSessionRepository` | MOD-I706 | "the login form", in the second session |
| Without the bean `HttpSessionEventPublisher` | MOD-I699 | "drops the pages" |
| The settings of Redis are set only at the start of the portal | new, see below | "hears of the end" |
| The layout manager as it was before this branch | new, see below | "new tabs are kept", 3 of about 40 runs |
| Attributes from CAS go into Tomcat's own session | MOD-I734 | "the attributes that CAS sent" |
| The session isn't deleted at the sign-out, with CAS | | "the sign-out at CAS" |
| Redis runs without saving its data | | "still signed in afterwards" |
| The second portal keeps its sessions in memory | | the test with two portals |

The specs of the suite cover MOD-I693 (Forgot Password), and MOD-I734 for the Attribute Swapper and
the SQL portlet. They weren't broken again here.

## Proposed LOG rows

| Row | Area | Text |
| --- | --- | --- |
| MOD-I? | Sessions | With sessions in Redis, a user could still lose a saved portlet setting (MOD-I769), when another portlet of the page saved, too, before the first save ended. The entries of all portlets were in one session attribute, and the slower request wrote back the old ones. **Fixed**: each entry has an attribute of its own. |
| MOD-I? | Sessions | With sessions in Redis, a layout change could delete every tab added since the sign-in, if another page of the user loaded while the change began. The new layout manager then kept the layout that the session had from the sign-in (compare MOD-I777). **Fixed**: the manager drops that copy first. 40 of 40 runs passed after it. |
| MOD-I? | Sessions | After a restart of Redis, the portal wasn't told any more when a session ended, until the portal restarted. Redis forgets `notify-keyspace-events`, which the portal set only at its start. **Fixed**: the portal checks it every 30 seconds. |
| MOD-I? | Sessions | The mode and window state of all portlets are in one session attribute. When requests overlap and each changes the window of another portlet, one of the changes can be lost. This comes from reading the code. Open. |
| MOD-I? | Sessions | When two pages show a portlet for the first time and the user saves its settings before the slower page ends, that page can still store the empty entry of MOD-I769. This comes from reading the code. The test "a portlet's settings" can't hit it, because its first page has ended before it saves. Open. |
| MOD-I? | Error pages | Without Redis, a guest waits about 8 seconds and gets Tomcat's plain error page. A signed-in user gets the portal's error page after 2 seconds. Open. |
