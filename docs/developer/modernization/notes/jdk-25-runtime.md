# The portal on JDK 25

Branch `build/jdk-25-runtime` in uPortal-start, on `build/jakarta-switch` at `20dc786`. uPortal has a
branch of the same name.

## What wasn't tested

* The change in `setenv.bat`. I have no Windows here.
* Tomcat's `daemon.sh`. I only read in the source of its `jsvc` (1.6.1) that it passes the new option on.
* The Docker images. They stay on JDK 21.

## What was broken

`portalInit` on JDK 25 stopped at the import of CalendarPortlet (MOD-I590), with
`NoClassDefFoundError: org/mozilla/javascript/ContextFactory`. The WARs of CalendarPortlet and
NewsReaderPortlet contain `js-engine-1.1-jdk14.jar`. It registers a JavaScript engine that needs Rhino,
which neither WAR has. `ScriptEngineManager` skipped such an engine on JDK 21 and stops on it on JDK 25.

## What changed

* The overlays of the two portlets leave the jar out. Their import and export scripts use the Groovy
  engine only: `${groovy(` occurs 74 times, and there is no JavaScript in them.
* `setenv.sh` and `setenv.bat` pass `--enable-native-access=ALL-UNNAMED`. Without it, Tomcat on JDK 25
  warns that `org.apache.tomcat.jni.Library` loads native code, and that a later JDK will refuse it. JDK 21
  accepts the option, so there is no test for the version.
* The build no longer warns that the portal isn't ready for Java 25. JDK 21 stays the one that the README
  and AGENTS.md name.

## Results

On this machine, with uPortal `1a286da`, HSQLDB and Tomcat 10.1.63:

| What | JDK | Result |
| --- | --- | --- |
| `portalInit` from an empty database, before the change | 25.0.5.1 | fails at the import of CalendarPortlet |
| `portalInit` from an empty database | 25.0.5.1 | passes |
| Start of Tomcat | 25.0.5.1 | no warning about native code |
| Playwright: calendar, news, announcements, notifications, feedback, bookmarks and Tomcat's webapps | 25.0.5.1 | 27 passed |
| `dataExport` of NewsReaderPortlet | 25.0.5.1 | 14 files |
| `dataInit` of CalendarPortlet and NewsReaderPortlet | 21.0.13.1 | passes |
| Playwright: calendar, news and Tomcat's webapps | 21.0.13.1 | 12 passed |

## Seen and not changed

During `portalInit`, JDK 25 warns that Guava calls `sun.misc.Unsafe::objectFieldOffset`, which a later JDK
will remove. That is in uPortal's own WAR.

## Proposed LOG row

| ID | Row |
| --- | --- |
| MOD-I590 | Fixed: the overlays of CalendarPortlet and NewsReaderPortlet leave out `js-engine-1.1-jdk14.jar`. `portalInit` passes on JDK 25. |
