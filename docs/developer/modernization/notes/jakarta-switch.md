# The switch from javax to jakarta (P6-2)

Branch `build/jakarta-switch` in uPortal-start, on `build/before-jakarta`, which starts at
`feat/uportal-6` `89480b3`. The half in uPortal (P6-1) is on its branch of the same name, with its
own `notes/jakarta-switch.md`. CI on this branch builds that one.

## What wasn't tested

* The runs below were on `4a09062`. The merge of landing 36 came after them.
* `5.17.9-uni1` with a uPortal of that version. I only checked that the build picks Tomcat 9.0.122 for it.
* Person attributes from LDAP. Sign-in through LDAP was tested.
* Redis in cluster or sentinel mode.
* Windows and macOS.
* `CI.yml` deploys the released uPortal 5.17.9, on Tomcat 9. A passing run there doesn't test the
  switch. `Integration`, `G-index`, `Migration equivalence` and `HTTP replay` do.

## The choice of the platform

`uPortalVersion` decides, in `PortalPlatform` of `buildSrc`:

| `uPortalVersion` | Tomcat | Portlet WARs | Portlet and Pluto APIs |
| --- | --- | --- | --- |
| a released 5.x, or a site's own build up to 5.17.9 (`5.17.9-uni1`) | 9.0.122 (`javaxTomcatVersion`) | as they are | Apache's |
| any other, such as 5.17.10-SNAPSHOT | 10.1.63 (`tomcatVersion`) | transformed | uPortal's |

`-PjakartaTransform` and `-PjakartaTransform=false` override it. The build stops when the chosen Tomcat
has the other Servlet API, which is what happens to a site with an old `gradle.properties`. It also stops
at `tomcatDeploy`, `tomcatConfig` and `deployPortletApp` when the installed Tomcat has it.

The jobs that run 5.17 didn't change, because `tests/db/equivalence.sh` already passes the version
each time it calls Gradle:

| Job | Its 5.17 side |
| --- | --- |
| `Migration equivalence` | 5.17.9 on Tomcat 9.0.122, then the build under test on 10.1.63, in one checkout |
| `HTTP replay`, `record` | a checkout of `master`, which has its own Gradle, Tomcat 8.5 and JDK 11. This branch doesn't touch it. I didn't run it |
| `CI` | 5.17.9 on Tomcat 9.0.122 |
| `DB harness`, `G-migrate` | none. Both databases are filled by the build under test |

## Commits

| Commit | Change |
| --- | --- |
| `build(jakarta)!: run uportal 6 on tomcat 10.1` | The choice above, Tomcat 10.1.63 and its checksum |
| `docs: say which tomcat and namespace each uportal gets` | README and AGENTS.md |
| `build(jakarta): drop the cc/pp api and old scan entries for uportal 6` | uPortal 6 has no CC/PP support. The allowlist of the removed-API scan loses Spring Session 2, and its entries for uPortal's wrappers match 5.17 only |
| `build(overlays): keep the names of method parameters` | Below, "Parameter names" |
| `test(replay): expect tomcat 10.1's charset and the headers of head` | The registry entries for the differences below |
| `fix(jakarta): count a site's own 5.17.9 as uportal 5` | It also refuses Tomcat 10.0 |
| `build: read every missing key from the example file` | An old `gradle.properties` gets as far as the message about Tomcat |
| `fix(jakarta): stop on a tomcat with the other servlet api` | Below, "After the review" |
| `fix(jakarta): transform the war that deployportletapp gets` | The same |
| `build(jakarta): list the javax code of the uportal overlay` | The same |

The other commits are copies of those on `build/before-jakarta`. `revert: build: give the gradle
daemon a heap of 1 gb` was a mistake and `build: give the gradle daemon a heap of 1 gb again` undoes it.
Leave both out of a replay, and the merge commit `a495884` too. `docker/Dockerfile` stays as it is. It
copies the assembled Tomcat and has had JDK 21 since P4-2.

## Results on CI

| Run | uPortal | Result |
| --- | --- | --- |
| Integration 51471217029 | `3335308` | passed. Its jobs are Playwright (HSQLDB, PostgreSQL 18, CAS), the cluster, G-migrate, the DB harness (PostgreSQL 18) and the query budgets |
| G-index 51471220212 | `3335308` | passed, with its seeded faults |
| Migration equivalence 51471226159 | `3335308` | passed: in place on PostgreSQL 18, and the copy from MariaDB 11.4 to PostgreSQL 18 |
| HTTP replay 51474378176 | `1a286da` | 6 unexplained differences in 2,387 requests, registered since |
| HTTP replay 51478365024 | `dcf428e` | passed, with the entries below |
| Migration equivalence 51478316394 | `dcf428e` | passed |
| Integration 51478309201 | `dcf428e` | failed. Playwright with CAS, Playwright on PostgreSQL 18 and the cluster ran out of heap in the transform, because this head had lost the setting of 1 GB. It is back since (`before-jakarta.md`) |
| Integration 51481418018, `full=true` | `d51aad6` | passed. Playwright on HSQLDB, PostgreSQL 18, MariaDB 12.3 and with CAS, the DB harness on all six databases, G-migrate on six pairs, the cluster and the query budgets |
| HTTP replay 51481424374 | `d51aad6` | passed |
| Migration equivalence 51481421282, `nightly=true` | `d51aad6` | 11 of 12 passed, in place on all six databases among them. The copy from MariaDB 10.6 to SQL Server 2025 fails, as in run 51237858059 on `javax`: `dbMigrate` refuses text that the windows-1252 columns can't store |
| G-index 51478312946 | `dcf428e` | passed |

No budget and no expected result changed, apart from the replay's registry. The removed-API scan has
no hit in uPortal's WAR. In the trial's it found one, `jakarta.el-api`.

## Results on this machine

* Playwright, `tests/ux/portlets`, `skin` and `i18n`, with the right-to-left specs: 227 passed
  (Chromium 1243, uPortal `3335308`).
* `tests/db/equivalence.sh in-place hsqldb`: equal exports.
* `tests/jakarta/deploy-check.sh` with the managed `shared/lib` and the 14 WARs: exit 0. Every
  context starts, and 116 of 120 JSPs compile. The other 4 fail on `javax` too (`war-transform.md`).
* By hand, with uPortal `1a286da`, because no spec covers them:

| What | How | Result |
| --- | --- | --- |
| Redis sessions | Redis on the same machine, `ORG_APEREO_PORTAL_SESSION_STORETYPE=redis` | sign-in works, and the user is still signed in after a restart of Tomcat |
| LDAP | an in-memory server, with a password for `student` that differs from the local one | the LDAP password signs in, a wrong one doesn't |
| SMTP | a server that stores what it gets | Forgot Password sends its mail with the reset link |
| Soffit | a small HTTP server and two portlet definitions | the answer is shown, `max-age` is respected, and all four signed headers arrive |

## The replay

| Requests | Difference | Cause |
| --- | --- | --- |
| 5, `HEAD /api/session.json` | no longer says `Content-Encoding: gzip` | The GET never said it. Servlet 6 answers HEAD by running `doGet`, so HEAD now has the length of the GET, 155 bytes, and Tomcat compresses from 1,024 |
| 1, `/basiclti-portlet/pages/proxy.jsp` | says UTF-8 in place of ISO-8859-1 | Tomcat's own `conf/web.xml` sets UTF-8 as the default charset of requests and responses since Tomcat 10. I checked a JSP without a charset on 9.0.122 and 10.1.63 |

The trial listed more. Addresses that end in a slash and `X-XSS-Protection` are as on 5.17 again
(uPortal's half), and entries that exist already explain the rest.

## Parameter names

Since Spring 6.1, `@RequestParam String x` and `@PathVariable String id` need the parameter's name in
the class file, which `javac` writes only with `-parameters`. I put a controller in Java and one in
Groovy into the uPortal overlay, without names in the annotations, and removed them again. Without the
option, both compile and answer 500 ("Name for argument of type [java.lang.String] not specified").
With it, both answer 200. A Java file that the Groovy compiler compiles has the names too.

## After the review

By hand, with uPortal `1a286da` and the released 5.17.9:

| What | Result |
| --- | --- |
| `tomcatDeploy` and `tomcatConfig` for uPortal 6 on an installed Tomcat 9, and for 5.17.9 on Tomcat 10.1 | all four stop with the message, and the deployed `uPortal` is still there |
| `tomcatInstall` with the other Tomcat installed | works in both directions |
| `master`'s `gradle.properties` with 5.17.10-SNAPSHOT | stops: "This uPortal needs Tomcat 10.1", and `tomcatVersion` is 8.5.100 |
| The same with 5.17.9 | stops at `images` in `docker.gradle`, because `gradleDockerPluginVersion` is 3.2.4. With 10.0.0 it builds and deploys, and says that `tomcatVersion` isn't used |
| `deployPortletApp` with the `javax` WAR of NotificationPortlet | transformed and deployed. The webapp starts on Tomcat 10.1.63 |
| The same WAR as `SiteNotification.war` | refused, and nothing is deployed. The exclude for its Ehcache is under the name `NotificationPortlet` |
| A WAR with `servlet-api-2.4.jar`, `2.5` or `javax.servlet-api-4.0.1.jar` | transformed, with a warning about the jar to take out |
| A jar with a `javax.servlet.Filter` and a JSP that imports `javax.servlet` in the uPortal overlay | both listed. Without them there is no warning |

uPortal's WAR has 37 files with one of the old names, in seven libraries. They are in
`overlays/jakarta-transform-excludes.txt` with a reason each. The review also named ezmorph and
netty-nio-client, in which this check finds none.

## Older faults found on the way

* With sessions in Redis, a POST of Forgot Password fails when the session is saved:
  `NotSerializableException: PortletHttpServletRequestWrapper`. The same specs on `feat/uportal-6`
  with Tomcat 9.0.122 log it too. The specs pass on both.
* On the switch, Redis logged one `ConcurrentModificationException` in `RedisSession.saveDelta`. The
  one run on `javax` didn't. I don't know whether the switch causes it.
* A user that LDAP accepts and no attribute source knows stays a guest, with a
  `NullPointerException` in `PortalEventFactoryImpl.getAttributesForUser`. The switch changed only
  names in that class. I didn't run it on `javax`.

## Proposed LOG rows

| ID | Row |
| --- | --- |
| MOD-D? | `uPortalVersion` chooses the platform in uPortal-start: a released 5.x gets Tomcat 9 and `javax` WARs, any other gets Tomcat 10.1 and transformed WARs. The jobs that run 5.17 didn't change. |
| MOD-I481 | Fixed: `tomcatConfig` puts `javax.annotation-api` in `shared/lib` for every build of uPortal 6. |
| MOD-I? | Tomcat 10.1's own `web.xml` sets UTF-8 as the default charset. Without a charset of its own, a JSP or servlet said ISO-8859-1 on Tomcat 9. Kept, and described in UPGRADING-6.0. |
| MOD-I? | With Redis sessions, Forgot Password can't save its session (`NotSerializableException: PortletHttpServletRequestWrapper`), on `javax` too. Open. |
| MOD-I? | A user without person attributes can't sign in (`NullPointerException` in `PortalEventFactoryImpl`). Seen with LDAP. Open. |
| MOD-I? | No CI job built the Docker images. The one on `ci/docker-images` passed with this branch merged (`99ef82d`, run 51494790139). |
