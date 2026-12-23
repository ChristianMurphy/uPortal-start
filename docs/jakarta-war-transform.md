# Jakarta WAR transform

uPortal 6 runs on Tomcat 10.1 and later, where the servlet, JSP and EL APIs are in `jakarta`
packages. The portlet WARs that uPortal-start bundles, and most portlets that sites build, are
compiled against the `javax` names and will stay that way upstream. ADR 0011 in uPortal decided
that uPortal-start transforms them from `javax` to `jakarta` when it builds the overlays. This
page describes that step. It is opt-in, and the normal build doesn't run it.

## The packages it renames

The step runs [Tomcat's Jakarta EE migration tool](https://github.com/apache/tomcat-jakartaee-migration)
on a WAR, with a narrow profile. It renames these packages and nothing else:

| `javax` | `jakarta` |
| --- | --- |
| `javax.servlet` (and `javax.servlet.jsp`, JSTL's `javax.servlet.jsp.jstl`) | `jakarta.servlet` |
| `javax.el` | `jakarta.el` |
| `javax.websocket` | `jakarta.websocket` |
| `javax.security.auth.message` | `jakarta.security.auth.message` |

Tomcat provides these APIs to every webapp. The step leaves every other `javax` package alone:

* `javax.portlet` stays, because the portal provides the Portlet 2.0 API in `shared/lib`,
  compiled against `jakarta.servlet`.
* `javax.persistence`, `javax.mail`, `javax.transaction` and `javax.xml.bind` stay. The WARs that
  use them package those APIs, and Hibernate 3 to 5 inside the WARs reads them under the `javax`
  names. The tool's own `TOMCAT` profile renames all of `javax.persistence`, `javax.ejb` and
  `javax.mail`, `javax.transaction` except `javax.transaction.xa`, and the JSR-250 annotations.
  The step uses its own profile for that reason.
* `javax.annotation` stays too, and that needs `shared/lib` to provide it. Tomcat 9 gave every
  webapp the JSR-250 API (`javax.annotation.Resource`, `PostConstruct`, `PreDestroy`) from its own
  `lib`. Tomcat 10.1 and 11 give only `jakarta.annotation`. A WAR that doesn't package
  `javax.annotation-api` then loses `@Resource` and `@PostConstruct` without an error, because Spring
  doesn't register the processor for them when it can't see the API. On 5.17, FeedbackPortlet,
  ResourceServingWebapp, basiclti-portlet, cas-proxy-test-portlet, esup-filemanager and
  pluto-testsuite package no such API, and esup-filemanager injects with `@Resource`. With
  `-PjakartaTransform`, `tomcatConfig` puts `javax.annotation-api` 1.3.2
  (`javaxAnnotationApiVersion`, untransformed) in `shared/lib`, and fails if it isn't there. A
  site that fills `shared/lib` itself adds it. The report says when a WAR uses these annotations
  without the API.

The tool rewrites class files (constant pool names and string constants), descriptors (`web.xml`,
`web-fragment.xml`), TLDs, JSPs, tag files, properties and XML files, and service files under
`META-INF/services`, whose names it also renames. It drops the signature of each jar it changes. A
jar it doesn't change keeps its signature.

The step doesn't take the tool's word for the result. It reads the input and the output WAR
again, nested jars included, and writes a report:

* which jars changed, and how many classes and other files in each;
* each descriptor, TLD, JSP, service and properties file that changed;
* each jar it excluded, and why;
* each file a webapp reads at run time (classes, JSPs, TLDs, XML, properties, service files, and
  any text file of the WAR itself, such as a JSP include named `.inc`) that still uses a renamed
  `javax` name. Such a file fails the step unless an exclude accepts it. A failed step leaves no
  WAR in `build/jakarta`;
* what needs a person to look at it: a WAR that uses JSR-250 annotations without the API, uPortal
  jars inside the WAR, jars that bundle the servlet, EL, WebSocket or portlet API, which the WAR
  shouldn't carry, excluded jars that still use the old names, and signature files it dropped;
* the jars that the tool's own default excludes copied unchanged (the tool knows them to have no
  Java EE references). The report still checks them;
* the other `javax` APIs each jar uses, which stay as they are.

## The bundled overlays

```bash
./gradlew -PjakartaTransform :overlays:CalendarPortlet:jakartaWar
./gradlew -PjakartaTransform assemble      # every overlay but uPortal
```

Each overlay's transformed WAR is `overlays/<name>/build/jakarta/<name>.war`, and its report is
`overlays/<name>/build/reports/jakarta-transform.txt`. The input is the WAR that `tomcatDeploy`
deploys, after the Pluto assembler for the portlets. The uPortal overlay is left out: uPortal moves
to `jakarta` in its source.

With the property, `tomcatDeploy` deploys the transformed WARs. `shared/lib` and the data tools
(`dataInit`, `dataImport` and `dataExport`) then use uPortal's own build of the portlet API and
the `jakarta.servlet` API. That needs a uPortal built on `jakarta.servlet` and Tomcat 10.1
(`tomcatVersion`).

Without `-PjakartaTransform`, or with `-PjakartaTransform=false`, the overlays don't have the task,
and `tomcatDeploy` deploys the `javax` WARs to Tomcat 9.

## Your own portlet WARs

```bash
./gradlew -PjakartaTransform jakartaTransformWar -PjakartaWar=/path/to/MyPortlet.war
```

This runs the same step on any WAR or jar. It writes `build/jakarta/MyPortlet.war` and
`build/reports/jakarta-transform-MyPortlet.txt`, and fails as the overlay step does. Deploy the
transformed WAR in place of the original. The portlet's source and its build stay as they are: a
portlet built for uPortal 6 still compiles against `javax.portlet` and `javax.servlet`.

## Excludes

`overlays/jakarta-transform-excludes.txt` lists what the step leaves alone, one line each:

```text
webapp | jar glob | reason
```

* `webapp` is a glob on the overlay's name, or on the file name without `.war` or `.jar` for
  `jakartaTransformWar` (`MyPortlet`). `*` matches every WAR.
* `icu4j-2.6.1.jar` names a jar in the WAR (`*` and `?` work). The tool copies it unchanged.
  Exclude a jar when the tool can't read it, or when it must keep the `javax` names, and say why
  in the reason.
* `ehcache-2.*.jar!/rest-management-private-classpath/*` names files inside a jar. The tool still
  transforms the jar, and the report accepts that those files keep a `javax` name. Use this for
  files that nothing loads in your deployment, and say why.
* `!/WEB-INF/old.inc` does the same for a file of the WAR itself.

The task refuses a line without a reason, and it warns about an exclude that doesn't match any
jar or file in the WAR. The report marks that exclude `UNUSED`.

## Checking a transformed WAR on Tomcat 10.1

`tests/jakarta/deploy-check.sh` deploys transformed WARs on a standalone Tomcat 10.1, without a
portal. For each one it reports whether the context started, whether each servlet initialized
(`PortletServlet` included), whether the classes named in `portlet.xml` and `web.xml` and every class
in `WEB-INF/classes` load with their members, and whether the JSPs compile with Tomcat's JspC.
It also reports whether each webapp sees `javax.annotation`, and whether Spring's root context
registered its annotation processor. `VALIDATE=1` also has Tomcat validate `web.xml`,
`web-fragment.xml` and the TLDs against their schemas.

```bash
./gradlew portalInit       # the database and portal.home that the portlets read
./gradlew -PjakartaTransform tomcatConfig assemble   # shared/lib with the JSR-250 API, and the WARs
# the shared/lib jars, transformed the same way (the JSR-250 API's classes don't change)
for jar in .gradle/tomcat/shared/lib/*.jar; do
    ./gradlew -PjakartaTransform jakartaTransformWar -PjakartaWar=$jar
done
JAVA_HOME=/path/to/jdk-21 PORTAL_HOME=.gradle/tomcat/portal ANT_JAR=/path/to/ant-1.10.15.jar \
    tests/jakarta/deploy-check.sh tomcat-10.1.62.tar.gz build/jakarta overlays/*/build/jakarta/*.war
```

Tomcat's JspC needs Apache Ant's `ant.jar` (`org.apache.ant:ant` on Maven Central), which isn't in
Tomcat's download. Get the Tomcat archive from Maven Central too (`org.apache.tomcat:tomcat`). Check
each download against the checksum Maven Central publishes next to it before you use it:

```bash
echo "$(curl -s <url>.sha512)  tomcat-10.1.62.tar.gz" | sha512sum -c    # Tomcat publishes SHA-512
echo "$(curl -s <url>.sha1)  ant-1.10.15.jar" | sha1sum -c               # Ant and the APIs, SHA-1
```

Without `PORTAL_HOME`, the portlets that read their database settings from `global.properties`
don't start.

Results are in `build/jakarta-deploy-check/summary.txt`, with each webapp's details and log
lines in `build/jakarta-deploy-check/results/`. The check fails when a context doesn't start, a
servlet is unavailable, a webapp can't see `javax.annotation`, or a class or JSP fails because of
a `javax` or `jakarta` container API.
It lists other JSP errors without failing. Compare those with Tomcat 9's JspC on the `javax` WAR.
Without a portal, nothing renders a portlet: `PortletServlet` starts and waits for the portal to
register it. Rendering needs uPortal on `jakarta`.
