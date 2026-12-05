# The javax to jakarta WAR transform (handoff)

Topic branch `build/war-transform` in uPortal-start. uPortal's branch of the same name holds only
the UPGRADING-6.0 section, which the coordinator applied from `.claude/handoff/war-transform/`
(see "Report"). ADR 0011, step 4, and
row P5-m of the readiness survey (`.claude/modernization/research/jakarta-readiness.md` in
uPortal, sections 2.6 and 4).

## Report

Status: review findings fixed (see "Review"), ready for a second look. Head: see the branch.
CI: the push runs of that head. They build uPortal's `build/war-transform` (071974fd4f, the
integration tip f3c9d78 plus the UPGRADING-6.0 section).

* **Done.** An opt-in Gradle step transforms every bundled overlay WAR except uPortal from `javax`
  to `jakarta` (`-PjakartaTransform`, `jakartaWar`), with a narrow profile, per-WAR excludes
  with reasons, and a report of what changed and what didn't. Adopters run the same step on their
  own WARs and jars (`jakartaTransformWar -PjakartaWar=...`). Without the property the build is
  unchanged.
* **Tool.** Tomcat's migration tool 1.0.13 with a profile of our own (`NarrowProfile`). Eclipse
  Transformer 1.0.0 left renamed names in all 14 WARs (generic signatures), and Tomcat's own
  `TOMCAT` profile renames all of `javax.persistence`, `javax.ejb` and `javax.mail`, `javax.transaction` except `javax.transaction.xa`, and the JSR-250 classes of `javax.annotation`, which the portlets need as `javax` (step 1).
* **JSR-250.** Tomcat 10.1 doesn't provide `javax.annotation`, which Tomcat 9 did. Six bundled WARs
  don't package it, and in esup-filemanager Spring then ignores `@Resource` without an error.
  With `-PjakartaTransform`, `tomcatConfig` now puts `javax.annotation-api` 1.3.2 in `shared/lib`
  and fails without it. The report and the deploy check catch a WAR that still lacks it (step 3,
  "Review").
* **Overlays.** All 14 transform: 8 cleanly, 6 with listed excludes (icu4j, Ehcache's agent files,
  bcutil, resource-server's `lib-provided`). Jars from uPortal are in WebProxyPortlet (5.17.3),
  CalendarPortlet and esup-filemanager (`uportal-search-api`) (step 2).
* **Tomcat 10.1.62 without a portal.** With 5.17.9's `portal.home` and HSQLDB, all 14 contexts start,
  all 26 `PortletServlet`s initialize, 1,163 classes load, and 116 of 120 JSPs compile. The other 4
  fail the same way on Tomcat 9 and `javax`. Rendering a portlet needs uPortal on `jakarta`
  (P6-1). Two upstream `web.xml` files fail schema validation, unchanged by the transform (step 3).
* **Drop candidates.** esup-filemanager, cas-proxy-test-portlet and ResourceServingWebapp
  transform cleanly and start. The transform doesn't decide whether to keep them (step 5).
* **UPGRADING-6.0 text** for uPortal, as a patch in `.claude/handoff/war-transform/`.

Beyond the brief: `tests/jakarta/deploy-check.sh` is committed, so a later step (P6-2) can run it
in CI. buildSrc checks the migration tool's jar against a pinned SHA-256
(`jakartaeeMigrationSha256`). The note proposes a correction to ADR 0011 and the first steps of
P6-2.

Open:

* **uPortal through patches.** `add_repo ChristianMurphy/uPortal` with push access was refused by
  this session's permission check ("[Unauthorized Access]"). As the coordinator asked, the
  uPortal changes are patches in `.claude/handoff/war-transform/`. 0001 and 0002 are applied
  (uPortal `build/war-transform` at 4095a32000). 0003, which names `-PjakartaTransform` and
  `tomcatConfig` as what puts `javax.annotation-api` in `shared/lib`, is still to apply. The LOG
  rows are in this note. The note stays at the path the guide gives for
  uPortal-start-only work, and the coordinator moves it at landing.
* No CI run of the deploy check (see "Evidence").
* The branch's commits have no `Co-Authored-By` or session lines, as the brief says, although a
  session reminder asked for them.
* Processes. The check script stopped Tomcat 10.1 after each run, and `hsqlStop` stopped the
  HSQLDB that `portalInit` started. Work directories are under `/home/user/wt` (deploy-check-*,
  compare, tools, t101), outside the repositories.
* Branch to delete later: none.

## What was built

* `JakartaTransformPlugin` and `JakartaWarTask` (buildSrc). With `-PjakartaTransform`, every
  overlay except uPortal gets `jakartaWar`. It transforms the WAR that `tomcatDeploy` deploys (the
  Pluto assembler's output for portlets) into `build/jakarta/<name>.war` and writes
  `build/reports/jakarta-transform.txt`. `assemble` depends on it. Without the property the
  plugin isn't applied, and the build is unchanged.
* `jakartaTransformWar` (`gradle/tasks/jakarta.gradle`), only with the property: the same step for
  any WAR or jar given with `-PjakartaWar=<path>`. This is the adopters' task, and it also
  transforms the `shared/lib` jars.
* `NarrowProfile`: the packages renamed are `javax.servlet` (with JSP and JSTL),
  `javax.el`, `javax.websocket` and `javax.security.auth.message`.
* `WarTransform`: runs Tomcat's migration tool 1.0.13 in the Gradle JVM through its API (the
  shaded jar, so its commons-compress and commons-io stay off the build classpath), then reads the
  input and output again and writes the report. A file read at run time that still uses a
  renamed name fails the task unless an exclude accepts it.
* `overlays/jakarta-transform-excludes.txt`: `webapp | jar glob | reason`, or
  `jar glob!/entry glob` to accept files inside a jar that the tool still transforms.
* `WarTransformTest`: 11 tests with seeded WARs (see "Evidence").
* `tests/jakarta/deploy-check.sh` and `jakarta-verify.jspx`: deploy transformed WARs on a
  standalone Tomcat 10.1 and report on each (see step 3).
* `docs/jakarta-war-transform.md`, for adopters and maintainers. It is added to `vale.sh docs`.

## Step 1: which tool

Both tools ran on the same 14 overlay WARs (the Pluto assembler's output, 5.17.9 overlays). Every
output was then scored with the same check the task runs (`WarTransform.inspect`). Ehcache's
agent files and resource-server's `lib-provided` jars were accepted for every tool alike.

| | Tomcat migration tool 1.0.13, narrow profile (chosen) | Tomcat tool, its `TOMCAT` profile | Eclipse Transformer 1.0.0, narrow rules | Eclipse Transformer, default rules |
| --- | --- | --- | --- | --- |
| Run time per WAR | 4 to 10 s | 4 to 10 s | 6 to 20 s | 12 to 45 s |
| icu4j 2.6.1's invalid class | stops with an error (exclude it) | stops | logs an error and exits 3, with the class copied | the same |
| WARs with files still using renamed names | 0 of 14 | 0 of 12 (2 stopped) | 14 of 14, in 1 to 8 jars each | 14 of 14, in 1 to 8 jars each |
| Renames `javax.persistence`, `javax.transaction`, `javax.ejb`, `javax.mail` | no | yes: in Announcements 826 more classes use `jakarta.persistence` | no | yes, and `javax.annotation`, `javax.xml.bind`, `javax.validation` |

The evidence for Tomcat's tool:

* Eclipse Transformer 1.0.0 doesn't rewrite a generic signature that starts with type parameters.
  In spring-web's `WebUtils` the methods `getNativeRequest` and `getNativeResponse` keep
  `<T:Ljava/lang/Object;>(Ljavax/servlet/ServletRequest;Ljava/lang/Class<TT;>;)TT;`, and JSTL's
  `ExpressionUtil` keeps a `javax/el/ValueExpression` signature. The code links, because
  descriptors are rewritten, but reflection on those methods (Spring's `ResolvableType`, for one)
  would fail with `TypeNotPresentException`. The same happens in spring-security-web,
  spring-boot, spring-test, resource-server-utils, Pluto's servlet adapter and uPortal's own
  5.17 jars inside WebProxyPortlet.
* Its default text rules don't cover `*.xml`, `*.properties` or Spring Boot's metadata files, and
  its default rules rename every Java EE package, which the portlets don't want.
* Tomcat's tool rewrites every constant that starts with a renamed package, and its text converter
  covers XML, properties, JSON and service files. Its own `TOMCAT` profile is too wide for the
  portlets: it renames all of `javax.persistence`, `javax.ejb` and `javax.mail`, `javax.transaction` except `javax.transaction.xa`, and the JSR-250 classes of `javax.annotation`. The WARs that use JPA, mail or JTA package those APIs
  themselves, and Hibernate 3 to 5 reads them by their `javax` names. The tool's API takes any
  `EESpecProfile`, so `NarrowProfile` gives the narrow profile ADR 0011 asked for. ADR 0011 says
  the narrow profile "renames only what Tomcat provides", and the tool's own profile doesn't do
  that.

Commands: `compare.sh` and `Score.java` in the session scratchpad, not committed. The Eclipse
Transformer narrow rules are its own `jakarta-renames.properties` and `jakarta-direct.properties`
cut to the four package families.

## Step 2: each overlay

Input: the 5.17.9 overlays, built by `assemble` (the WAR that `tomcatDeploy` deploys). "Changed"
counts nested jars plus `WEB-INF/classes` and the WAR's own files.

| Overlay | Archives changed | Classes changed | Result | Excludes and accepted entries |
| --- | --- | --- | --- | --- |
| Announcements 2.5.3 | 61 of 86 | 722 | transforms with listed exceptions | Ehcache 2.10 agent files |
| BookmarksPortlet 1.3.1 | 34 of 47 | 609 | transforms with listed exceptions | Ehcache 2.10 agent files |
| CalendarPortlet 2.7.4 | 125 of 185 | 865 | transforms with listed exceptions | `icu4j-2.6.1.jar` (the tool stops on it), `bcutil` (keeps its signature), Ehcache 2.8 agent files |
| FeedbackPortlet 1.3.2 | 44 of 66 | 558 | transforms cleanly | none |
| NewsReaderPortlet 5.1.5 | 77 of 118 | 728 | transforms with listed exceptions | `icu4j-2.6.1.jar` |
| NotificationPortlet 4.8.4 | 90 of 130 | 1018 | transforms with listed exceptions | Ehcache 2.10 agent files |
| ResourceServingWebapp 1.0.48 | 26 of 35 | 504 | transforms cleanly | none |
| SimpleContentPortlet 3.4.4 | 84 of 141 | 713 | transforms cleanly | none |
| WebProxyPortlet 2.4.1 | 95 of 141 | 1270 | transforms with listed exceptions | `bcutil` |
| basiclti-portlet 1.5.1 | 14 of 22 | 164 | transforms cleanly | none |
| cas-proxy-test-portlet 1.0.2 | 18 of 24 | 666 | transforms cleanly, but packages `servlet-api-2.3.jar` | none |
| esup-filemanager 4.0.0 | 52 of 83 | 577 | transforms cleanly | none |
| pluto-testsuite 2.1.0-M3 | 9 of 10 | 166 | transforms cleanly | none |
| resource-server 1.5.3 | 39 of 88 | 551 | transforms with listed exceptions | `tomcat-embed-*.jar` in `WEB-INF/lib-provided` |

All 14 overlays transform. Each exception, and why it is safe:

* **icu4j 2.6.1** (Calendar, NewsReader) has a class file that neither tool can parse
  (`com/ibm/icu/impl/data/LocaleElements_zh__PINYIN.class`, "Unrecognized constant pool tag value
  60"). Tomcat's tool stops on it. Excluded: icu4j doesn't use a Java EE API, so the copy is what a
  transform would give. This is the same jar that ADR 0011 says aborted Tomcat's `legacyAppBase`.
* **Ehcache 2.8 and 2.10** (Announcements, Bookmarks, Calendar, Notification) keep their REST
  management agent as `rest-management-private-classpath/**/*.class_terracotta`, loaded by a
  private class loader. The tool renames their paths and leaves their content, so 223 to 283 of
  them still name `javax.servlet`. The agent starts only when a portlet's Ehcache configuration
  enables `ManagementRESTServiceConfiguration`, and none does. Accepted, not excluded, so the
  rest of each Ehcache jar is still transformed.
* **bcutil** (Calendar, WebProxy) is signed by Bouncy Castle and has no Java EE references. The
  tool already copies `bcprov` and `bcpkix` unchanged. Excluded so that bcutil keeps its
  signature too.
* **resource-server's `WEB-INF/lib-provided`** holds the embedded Tomcat 9 for `java -jar`.
  Tomcat never loads that directory. Excluded.
* **cas-proxy-test-portlet's `servlet-api-2.3.jar`**: the report lists it as "bundles Servlet, EL or
  WebSocket API classes". Tomcat loads `jakarta.servlet` from its own `lib` first, so the WAR's
  copy is never used. It should still go from the WAR.
* NotificationPortlet's janino and commons-compiler lose a `DUMMY` signature, which is a test
  signature, not a publisher's.

"Class verified by loading it": on Tomcat 10.1 every class that `portlet.xml` and `web.xml` name,
and every class in each `WEB-INF/classes`, loads through the webapp's class loader, and its
declared members resolve (step 3). The check covers a class inside the WARs' jars only when
Spring's startup or one of these classes loads it.

Descriptors: no portlet's `web.xml`, `portlet.xml`, JSP or TLD needed a change. The `web.xml`
files declare Servlet 2.3 (a DTD) to 3.0, which Tomcat 10.1 and 11 still accept, and
resource-server has none. The `portlet.xml` files declare Portlet 1.0 or 2.0. cas-proxy-test-portlet
and esup-filemanager name the 2.0 schema with `version="1.0"`, as they do on `javax`. With
`VALIDATE=1`, Tomcat 10.1 accepts every TLD and 12 of the 14 `web.xml` files. The other two fail
on `javax` too (step 3).

JSR-250: FeedbackPortlet, ResourceServingWebapp, basiclti-portlet, cas-proxy-test-portlet,
esup-filemanager and pluto-testsuite package no `javax.annotation` API. On Tomcat 9 it came from
Tomcat's `lib/annotations-api.jar`. Tomcat 10.1 has only `jakarta.annotation`. The report marks
the four of them whose classes name `@Resource`, `@PostConstruct` or `@PreDestroy` (Feedback,
ResourceServingWebapp, cas-proxy-test-portlet, esup-filemanager). basiclti-portlet and
pluto-testsuite don't use the annotations.

Jars from uPortal inside portlet WARs (they move to `jakarta` with uPortal, P6-1):

* WebProxyPortlet: `uPortal-content-portlet-5.17.3.jar`, `uPortal-persondir-5.17.3.jar`,
  `uPortal-layout-core-5.17.3.jar`, `uPortal-rendering-5.17.3.jar`, `uPortal-utils-core-5.17.3.jar`
  and the other `uPortal-*-5.17.3` jars it packages. It also packages Pluto 2.1.0-M3's
  `pluto-container` and `pluto-portal-driver`, and `person-directory` 1.8.16.
* CalendarPortlet: `uportal-search-api-4.3.1.jar`. esup-filemanager: `uportal-search-api-4.0.1.jar`.

The transform didn't change the portlets' own `web.xml`, `portlet.xml` or JSPs: no bundled portlet refers to a
servlet class in them. pluto-testsuite's `introduction.jsp` is the only JSP the transform changed.
The rest of the text the tool changed is in libraries: JSTL's TLDs and messages, Spring Boot's
auto-configuration metadata (NotificationPortlet, resource-server) and Hibernate Validator's log
messages.

## Step 3: Tomcat 10.1 without a portal

Setup, all local (no container was needed, so there is no CI job for this):

* Tomcat 10.1.62 from Maven Central (`org.apache.tomcat:tomcat:10.1.62@tar.gz`, SHA-512 checked),
  on OpenJDK 11.0.33, the portal's JDK.
* `shared/lib`: the 6 jars uPortal-start's `tomcat.gradle` puts there on 5.17 (ccpp 1.0,
  `pluto-container-api`, `pluto-container-driver-api` and `pluto-taglib` 2.1.0-M3,
  `person-directory-api` 1.8.16, `portlet-api_2.1.0_spec` 1.0), each transformed with
  `jakartaTransformWar`. The portlet API jar came out with 4 changed classes: the hybrid
  `javax.portlet` API compiled against `jakarta.servlet` that ADR 0011 describes is the tool's
  own output, as the spike found. `person-directory-api` didn't change.
* `portal.home` and HSQLDB from `portalInit` on this branch (5.17.9). Tomcat 9 wasn't started.
* `tests/jakarta/deploy-check.sh` with the 14 WARs from `jakartaWar`.

| Run | Contexts started | Notes |
| --- | --- | --- |
| Without `portal.home` and the database | 10 of 14 | Calendar, NewsReader, SimpleContent and WebProxy stop in `ContextLoaderListener` on unresolved `portal.home` and `hibernate.*` placeholders: configuration, not the transform |
| `portal.home` and HSQLDB | 14 of 14 | the results below |
| The same with `VALIDATE=1` | 12 of 14 | WebProxyPortlet's and esup-filemanager's `web.xml` fail schema validation, unchanged by the transform (below) |
| After the review, without `javax.annotation-api` in `shared/lib` | 14 of 14, check fails | `jsr250=MISSING` for the 6 WARs without the API. Spring's annotation processor isn't registered in esup-filemanager, Feedback, ResourceServingWebapp and cas-proxy-test-portlet |
| After the review, with `javax.annotation-api` 1.3.2 in `shared/lib` | 14 of 14, check passes | every webapp sees `javax.annotation`. esup-filemanager's processor is registered. Feedback, ResourceServingWebapp and cas-proxy-test-portlet don't register it on Tomcat 9 and `javax` either (checked on the managed Tomcat 9.0.122) |

With `portal.home` and HSQLDB:

* Every one of the 26 `PortletServlet`s (load-on-startup 1) initialized. Each then waits for the
  portal: `PortletServlet.init` starts a timer that retries the registration with `PlutoServices`
  every 10 seconds. No servlet is unavailable. The only servlets not loaded are the ones with
  load-on-startup -1.
* Every `portlet-class` loads and is a `javax.portlet.Portlet` from the shared class loader.
  1,163 classes load with their members resolved: the ones `portlet.xml` and `web.xml` name, and
  every class in each `WEB-INF/classes`. No class failed, for the transform or for any other
  reason.
* Every Spring root context started, with Hibernate 3.6 to 5.6 against HSQLDB (Calendar,
  NewsReader, Bookmarks, Announcements, Notification, SimpleContent, WebProxy, Feedback), and
  Spring Boot 1.5 (NotificationPortlet) and 2.7 (resource-server) started inside Tomcat 10.1.
* JSPs, compiled by Tomcat 10.1's JspC: 116 of 120 compile. The other 4 fail the same way under
  Tomcat 9.0.122's JspC on the `javax` WARs, so the transform didn't cause them, and no error
  names a container API. BookmarksPortlet's 2 JSPs that use its tag files (JspC compiles the tag
  files under a different package than the JSPs expect), 1 pluto-testsuite JSP (a
  `NullPointerException` inside JspC) and resource-server's only JSP, which uses JSTL while the
  WAR packages no JSTL.
* With `VALIDATE=1` Tomcat validated `web.xml`, `web-fragment.xml` and the TLDs. 12 `web.xml`
  files and every TLD passed. WebProxyPortlet's `web.xml` declares `version="2.5"` and
  esup-filemanager's `version="3.0"`, both in the J2EE 1.4 namespace with a schema location that
  doesn't exist. A validating parser rejects them. The transform left both files unchanged
  (`cmp` of the input and output). Tomcat 9, 10.1 and 11 don't validate by default, so this matters
  only to a site that turns `xmlValidation` on. The fix belongs in those portlets.

What can't be proven before uPortal is on `jakarta`:

* Rendering. No portlet renders, takes an action or serves a resource without the portal: the
  portal's Pluto container calls `PortletServlet` through a cross-context dispatch, and uPortal
  5.17's container is `javax`. That needs P6-1 (uPortal and its in-tree Pluto on `jakarta`).
* So the portlets' request paths are untested on Jakarta. That covers Spring Portlet MVC's handlers, their
  DAOs on real requests, JSPs running with the portlet tag library, and old Spring 3.2 and 4.3
  code that may call removed Servlet methods. The removed-API scan covers that last part
  statically, and per-portlet specs (ADR 0010) are the plan for the rest.
* Tomcat 11 wasn't tried. The Pages 4.0 removals are covered by the overlay rules (JSTL 1.2.5, the
  Spring 3 `jsp.el` patch) and the removed-API scan.
* Class loading covers `WEB-INF/classes` and what Spring's startup reaches in the jars. A jar class
  that nothing loads at startup, such as one that builds a class name from strings at run time,
  shows up only when a portlet runs.

## Step 5: overlays the survey suggests 6.0 stops bundling

The transform doesn't decide this. All three transform without an exclude and start on Tomcat
10.1. The reasons to stop bundling them are the survey's, and the decision is the owner's.

| Overlay | Transform | Tomcat 10.1 | What else the run shows |
| --- | --- | --- | --- |
| esup-filemanager 4.0.0 | clean, 52 of 83 archives changed | starts; its `PortletServlet` initialized; 84 classes load; 24 JSPs compile | needs the Spring 3.1.1 `jsp.el` patch (MOD-I61). Its `web.xml` fails schema validation (above). It packages `uportal-search-api-4.0.1`. Upstream is now a Spring Boot application |
| cas-proxy-test-portlet 1.0.2 | clean, 18 of 24 archives changed | starts; its `PortletServlet` initialized; 9 classes load; 2 JSPs compile | packages `servlet-api-2.3.jar`, which the transform renames to `jakarta.servlet` classes that Tomcat never loads. CAS client 3.1.10 and log4j 1.2.17. A test tool |
| ResourceServingWebapp 1.0.48 | clean, 26 of 35 archives changed | starts; its `DispatcherServlet` initialized; 9 classes load; its JSP compiles | needs the Spring 3.1.4 `jsp.el` patch. The `resource-server` overlay (1.5.3) is the current line of the same project |

Without esup-filemanager and ResourceServingWebapp, FeedbackPortlet (Spring 3.2.18) is the only
bundled WAR left that needs `overlays/patches/spring3-jsp-el`. cas-proxy-test-portlet is on Spring
4.2.5 and doesn't need it.

## Proposed correction to ADR 0011 (uPortal)

The ADR's Decision Outcome, item 4, reads: "uPortal-start's overlay build runs Tomcat's
Jakarta migration tool on each bundled WAR, with a narrow profile that renames only what Tomcat
provides (servlet, JSP, EL and WebSocket) and leaves each WAR's own `javax.persistence` and
`javax.mail` alone."

What is true: none of the tool's own profiles does that. `SERVLET` renames only `javax.servlet`
(JSP included) and leaves `javax.el` and `javax.websocket`, which JSTL 1.2.5 and Spring use.
`TOMCAT`, the default and the one Tomcat's `legacyAppBase` uses, also renames all of `javax.persistence`, `javax.ejb` and `javax.mail`, `javax.transaction` except `javax.transaction.xa`, and the JSR-250 classes of `javax.annotation` (its
pattern: `annotation[/.](<the JSR-250 classes>)|ejb|el|mail|persistence|security[/.]auth[/.]message|servlet|transaction(?![/.]xa)|websocket`).
`EE` renames every Java EE package. The tool's API takes any
`EESpecProfile`, so the narrow profile is one uPortal-start supplies (`NarrowProfile`).

Evidence: step 1 of this note. With `TOMCAT`, 72 to 838 more classes per Hibernate portlet WAR
use `jakarta.persistence`, the most in SimpleContentPortlet. In FeedbackPortlet 207 more classes
use `jakarta.mail`. With `NarrowProfile`, the only new `jakarta` names in any WAR are the four
package families. `WarTransformTest.renamesTheContainerApisAndNothingElse`
fails if the profile renames `javax.persistence` (a seeded fault).

Proposed text for item 4:

> 4. **Portlet WARs transformed at build time (opt-in in uPortal-start, `-PjakartaTransform`).**
>    uPortal-start's overlay build runs Tomcat's Jakarta migration tool on each bundled WAR with a
>    profile of its own that renames only what Tomcat provides: `javax.servlet` (with JSP and
>    JSTL), `javax.el`, `javax.websocket` and `javax.security.auth.message`. None of the tool's
>    own profiles does this: `TOMCAT` also renames all of `javax.persistence`, `javax.ejb` and
>    `javax.mail`, most of `javax.transaction` and the JSR-250 annotations, which the WARs package
>    or get from `shared/lib` and use under their `javax` names. A per-WAR exclude list, each line with a reason, handles
>    jars the tool can't read or must leave alone. The build fails when the tool stops, or when a
>    file read at run time still uses a renamed name. A linkage scanner fails the build when a WAR
>    references a class or method that Servlet 6 removed.

Proposed addition under "Convert portlet WARs at deploy time with Tomcat's `legacyAppBase`":

> * Bad, because its default profile (`TOMCAT`) also renames all of `javax.persistence`,
>   `javax.ejb` and `javax.mail`, and most of `javax.transaction`, which the portlet WARs package
>   themselves.

Proposed addition under "More Information":

> * Eclipse Transformer 1.0.0 was compared on the 14 bundled WARs and not chosen. It doesn't
>   rewrite generic signatures that start with type parameters, such as spring-web's
>   `WebUtils.getNativeRequest`, so reflection on those methods fails after the transform.
>   (uPortal-start, `docs/developer/modernization/notes/war-transform.md`.)

## Proposed first steps of P6-2

To take the standalone check to a running portal once uPortal is on `jakarta` (P6-1):

1. Install Tomcat 10.1 through `tomcatInstall` (`tomcatVersion`), with the `server.xml` changes
   P6-2 plans.
2. Fill `shared/lib` from the Jakarta build: uPortal's `uPortal-pluto-*` jars, and the portlet API
   jar passed through `jakartaTransformWar`, or a uPortal module that publishes it, as ADR 0011
   item 3 says. Run `jakartaTransformWar` on `ccpp` too. `person-directory-api` doesn't change.
   `tomcatConfig` already adds `javax.annotation-api` 1.3.2 with `-PjakartaTransform`, which
   Tomcat 9's lib provided.
3. Have `tomcatDeploy` deploy `build/jakarta/<name>.war` for every overlay except uPortal when
   `-PjakartaTransform` is set. `GradleTomcatDeployPlugin` picks the file today.
4. Run `portalInit` with the property, then `tests/jakarta/deploy-check.sh` against the managed
   Tomcat (it should then take the installed Tomcat instead of a tarball). Expect each
   `PortletServlet` to register now that `PlutoServices` exists.
5. Run the Playwright suite and the Pluto test suite spec (ADR 0010). They are the first tests
   that render the transformed portlets.
6. Add a CI job for steps 4 and 5 beside `integration.yml`, and make the property the default
   once it passes.

## UPGRADING-6.0.md (uPortal)

The section "Portlet WARs are transformed from javax to jakarta" is patch 0001 in
`.claude/handoff/war-transform/`, applied on uPortal's `build/war-transform` as 071974fd4f. Patch
0002 corrects it after the review: `javax.annotation` comes from `shared/lib`. `vale.sh docs` and
`remark` pass on the patched file.

## Review

The reviewer session reviewed 1484a87, then 462616b (finding A), and found the following. Each fix is a new commit.

| # | Finding | Done |
| --- | --- | --- |
| 1 | JSR-250 is off on Tomcat 10.1 for the 6 WARs without `javax.annotation`, and esup-filemanager's `@Resource` field is never injected | Fixed. The report marks a WAR that names `@Resource`, `@PostConstruct` or `@PreDestroy` without the API. The deploy check fails when a webapp can't see `javax.annotation`, and records whether Spring registered its processor. The docs, the UPGRADING patch (0002) and P6-2's steps put `javax.annotation-api` 1.3.2 in `shared/lib`. Runs in step 3 |
| 2 | An old `gradle.properties` breaks buildSrc | Already fixed in 42a559c: buildSrc takes the two keys from the example |
| 3 | A JSP include named `.inc` keeps `javax.servlet`, and the check passes it | Fixed. The report reads every text file of the WAR itself, whatever its extension, and `!/<entry>` accepts one. JspC's "resolves to a package" error counts as a container API error |
| 4 | The reviewer's seeded faults left the tests passing | Fixed. New tests fail on each of them (see "Evidence") |
| 5 | The report doesn't show the tool's default excludes | Fixed. It lists the jars they copied unchanged, and still checks them |
| 6 | A failed transform leaves its WAR in `build/jakarta` | Fixed. The task deletes it |
| 7 | The `*` excludes apply to every WAR, and the Ehcache reason is incomplete | Fixed. Each exclude lists its overlays, and the Ehcache reason gives both triggers |
| 8 | Unfilled placeholders in the note | Fixed |
| 9 | FeedbackPortlet's `disableURLRewriting` is ignored on 10.1 | Not fixed here: a Tomcat 10.1 overlay fix, not the transform. Feedback's `web.xml` declares Servlet 2.3, so `<tracking-mode>` needs a new descriptor. It is a LOG row for P6-2 |
| 10 | Rewritten entries get the current time | Noted. The entries are the same from run to run, and the zip bytes aren't |
| 11 | `TOMCAT` renames all of `javax.persistence`, `ejb` and `mail`, not parts | Fixed in the docs, the javadoc and this note. Commit 52622ed's body is pushed and keeps "parts" |
| 12 | Report wording for uPortal jars, `lib-provided` and the portlet API jar itself | Fixed |
| 13 | A dead `failed=1` in a subshell, and inner classes counted as JSPs | Fixed |
| A | The pin ran inside `compileJava`, which compile avoidance skips for a jar whose API didn't change | Fixed. `verifyMigrationTool` never counts as up to date, and `compileJava` depends on it |
| B | Patch 0002 says uPortal-start already puts `javax.annotation-api` in `shared/lib`, and nothing did | Fixed, as the coordinator asked, by making it true. With `-PjakartaTransform`, `tomcatConfig` adds `javax.annotation-api` 1.3.2 to `shared/lib`, removes it again without the property, and fails if it is missing (seeded: without the dependency, "javax.annotation-api is missing from .gradle/tomcat/shared/lib"). The deploy check then passes with `build/jakarta` made from the managed `shared/lib`, without a manual step (exit 0). Patch 0003 names the property and the task |
| Minor | A FreeMarker or Velocity comment that names `javax.servlet` fails the transform | Fixed. `.ftl` and `.vm` comments are stripped before the scan, with a test |
| 14 | No checksum step for Tomcat and Ant in the deploy check docs | Fixed in the docs. The migration tool itself is pinned by SHA-256 (42a559c) |


## Evidence

All on this machine, 2026-12-05, OpenJDK 11.0.33 for the portal, Tomcat and the tools, and the
Gradle daemon on OpenJDK 21. No browser was used. Maven Central answered 429, so local builds used
Google's mirror through an init script outside the repository (guide section 8).

* The migration tool: `jakartaeeMigrationSha256` pins the SHA-256 of
  `jakartaee-migration-1.0.13-shaded.jar`. Before pinning it, I checked the jar against Maven
  Central's SHA-1 and its PGP signature (good, key `A9C5DF4D22E99998D9875A5110C01C5A2F6059E7`,
  Mark Thomas, in Tomcat's KEYS). A wrong value in `gradle.properties` stops `:buildSrc:compileJava`
  with `Checksum mismatch for ...jakartaee-migration-1.0.13-shaded.jar`. The check is its own task,
  `verifyMigrationTool`, which runs in every build: after a first build, a wrong value fails it
  while `compileJava` would be UP-TO-DATE. A `gradle.properties`
  without the two new keys still builds, because buildSrc takes them from the example.
* `./gradlew :buildSrc:test`: 22 tests pass (`WarTransformTest` 11, `RemovedApiScannerTest` 5,
  `SnapshotComparisonTest` 6). CI's `CI.yml` already runs `:buildSrc:test`.
* The reviewer's seeded faults, each now failing a test: `readAtRunTime` without
  `jsp|tag|tld|xml|properties` and `RENAMED` limited to `servlet` fail
  `findsLeftoversInEveryKindOfFileReadAtRunTime`, and an entry exclude that accepts every entry
  fails `anEntryExcludeAcceptsOnlyTheEntriesItNames`.
* Seeded faults, each reverted and never committed:
  * `readAtRunTime` no longer reads `*.class_*` files.
    `failsAnEntryTheToolDidNotTransformUnlessAccepted` fails with
    `expected: <[WEB-INF/lib/ehcache-2.10.6.jar]> but was: <[]>`.
  * `NarrowProfile` also renames `javax.persistence`. `renamesTheContainerApisAndNothingElse` fails
    with `javax.persistence is the WAR's own API and keeps its name`.
* `./gradlew -PjakartaTransform :overlays:<each>:jakartaWar`: 14 of 14 pass with the committed
  excludes. In the first run, without excludes, 10 failed. Calendar and NewsReader stopped on
  icu4j. The other 8 reported files that still used renamed names. They were Ehcache's agent files, resource-server's `lib-provided`, a
  comment in logback's service file, and documentation (`META-INF/DEPENDENCIES`, XSD and DTD
  text, `package.html`). That led to the excludes and to scanning only files read at run time,
  without comments.
* Without the property, `tasks --all` doesn't list a Jakarta task, at the root or in an overlay. With
  it, the overlays list `jakartaWar`. `portalInit` without the property ran as before (BUILD
  SUCCESSFUL).
* `tests/jakarta/deploy-check.sh`: the three runs in step 3, plus a last run with the committed
  script: exit 0. Every context starts, every servlet with load-on-startup 1 initialized, and JspC
  reports `Compilation error` for 2 Bookmarks JSPs, 1 pluto-testsuite JSP and 1 resource-server
  JSP, none of them about a container API.
* Seeded faults for the deploy check: the untransformed `javax` WARs of BookmarksPortlet and
  basiclti-portlet. The check exits 1. BookmarksPortlet doesn't start
  (`ClassNotFoundException: javax.servlet.ServletContextListener` for Spring's listeners).
  basiclti-portlet does start, because its only servlet is `PortletServlet` from `shared/lib` and
  its classes refer only to `javax.portlet` types. Its JSPs fail with
  `NoClassDefFoundError: javax/servlet/jsp/tagext/TagLibraryValidator` (9 container API errors).
  The first version of the check passed basiclti. It counted JSP errors by a message that JspC
  doesn't print for a missing class. An earlier version ran JspC without Ant and read "0 errors"
  from a JspC that never started. Both are fixed: the check counts JspC's
  `Compilation error` lines, and fails when JspC exits non-zero without one or when fewer JSPs
  compile than failed and passed together.
* Tomcat 9.0.122's JspC on the `javax` BookmarksPortlet, pluto-testsuite and resource-server WARs:
  2, 1 and 1 `Compilation error`, with the same causes as Tomcat 10.1's JspC on the transformed
  WARs.

Not done: a CI run of the deploy check. It needs `portalInit` for `portal.home` and the database,
which makes it as heavy as `integration.yml`. It fits P6-2, where `tomcatDeploy` deploys the
transformed WARs on Tomcat 10.1.

## Proposed LOG rows

The coordinator sets the numbers.

| ID | Kind | Row |
| --- | --- | --- |
| MOD-I474 | finding | Tomcat's migration tool 1.0.13 with its `TOMCAT` profile renames all of `javax.persistence`, `javax.ejb` and `javax.mail`, `javax.transaction` except `javax.transaction.xa`, and the JSR-250 classes of `javax.annotation`: 72 to 838 more classes per Hibernate portlet WAR use `jakarta.persistence`. The portlets package those APIs and Hibernate 3 to 5 reads them as `javax`. uPortal-start's transform passes the tool a narrow profile of its own (`NarrowProfile`): servlet, JSP, EL, WebSocket, JASPIC. (`build/war-transform`, notes/war-transform.md) |
| MOD-I475 | finding | Eclipse Transformer 1.0.0 doesn't rewrite generic signatures that start with type parameters, such as spring-web `WebUtils.getNativeRequest`, so reflection on those methods would fail after the transform. It left renamed names in 1 to 8 jars of each of the 14 overlay WARs, with its default rules and with narrow ones. Its default rules also rename every Java EE package. uPortal-start uses Tomcat's tool instead. (notes/war-transform.md, step 1) |
| MOD-I476 | finding | Ehcache 2.8 and 2.10 keep their REST management agent as `*.class_terracotta` files. The transform renames their paths, not their content. Accepted in `overlays/jakarta-transform-excludes.txt`: the agent is off in every bundled portlet. A site that turns it on loses it on Jakarta. |
| MOD-I477 | finding | icu4j 2.6.1 (Calendar, NewsReader) has a class file no tool can parse. Tomcat's tool stops, and Eclipse Transformer logs an error and goes on. Excluded: icu4j doesn't use a Java EE API. |
| MOD-I478 | finding | WebProxyPortlet 2.4.1's and esup-filemanager 4.0.0's `web.xml` declare Servlet 2.5 and 3.0 in the J2EE 1.4 namespace, so they fail schema validation (`xmlValidation`) on any Tomcat. Off by default. Unchanged by the transform. Fix upstream. |
| MOD-I479 | finding | cas-proxy-test-portlet 1.0.2 packages `servlet-api-2.3.jar`. Tomcat never loads it. It should go from the WAR. |
| MOD-I480 | result | P5-m: the opt-in WAR transform (`-PjakartaTransform`, `jakartaWar`, `jakartaTransformWar`) transforms all 14 bundled overlays (8 cleanly, 6 with listed excludes). On a standalone Tomcat 10.1.62 with a transformed `shared/lib` and 5.17.9's `portal.home` and HSQLDB, all 14 start, all 26 `PortletServlet`s initialize, 1,163 classes load with their members, and 116 of 120 JSPs compile (the other 4 fail the same way on Tomcat 9 and `javax`). Rendering needs uPortal on `jakarta` (P6-1). |
| MOD-I481 | finding | Tomcat 10.1 and 11 don't provide `javax.annotation`, which Tomcat 9's `annotations-api.jar` did. FeedbackPortlet, ResourceServingWebapp, basiclti-portlet, cas-proxy-test-portlet, esup-filemanager and pluto-testsuite package no such API. Spring then doesn't register `CommonAnnotationBeanPostProcessor`, and esup-filemanager's `@Resource` field is never injected, without an error. `javax.annotation-api` 1.3.2 goes in `shared/lib` (P6-2). Found by the review of `build/war-transform`. |
| MOD-I482 | finding | FeedbackPortlet 1.3.2's `META-INF/context.xml` sets `disableURLRewriting`, which Tomcat 10 removed ("failed to set property"). Its `web.xml` declares Servlet 2.3, which has no `<tracking-mode>`. P6-2 needs an overlay descriptor with `<tracking-mode>COOKIE</tracking-mode>`. |
| MOD-D62 | decision for the owner | Which of esup-filemanager, cas-proxy-test-portlet and ResourceServingWebapp 1.0.48 6.0 stops bundling. The transform doesn't block any of them (notes/war-transform.md, step 5). |
