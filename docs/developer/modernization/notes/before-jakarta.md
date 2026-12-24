# Before the switch to Jakarta

Branch `build/before-jakarta` in uPortal-start, from `feat/uportal-6` at `89480b3`. uPortal has no
branch of this name, so CI builds `feat/uportal-6`. It contains the parts of P6-2 that leave a
portal on `javax` as it is. The switch itself is on `build/jakarta-switch`.

## What wasn't tested

* `tests/jakarta/deploy-check.sh` wasn't run again.
* The Docker images weren't built, because Docker doesn't run here. For the CLI image I copied the files
  that its Dockerfile copies into an empty directory and ran `./gradlew tasks` there. It fails without
  `gradle.properties.example` and passes with it.
* `-PjakartaTransform` has no CI run. It needs a uPortal on `jakarta.servlet`, which the switch brings.

## Commits

| Commit | Change |
| --- | --- |
| `build(scan): read a jakarta war with the rules for javax` | The removed-API scan looked for `javax` names only. It would have passed every jakarta WAR, because it found nothing in it |
| `fix(feedback): keep session ids out of urls without a tomcat setting` | The overlay's `web.xml` sets the tracking mode `COOKIE`. Its `context.xml` no longer sets `disableURLRewriting`, which Tomcat 10 removed |
| `build(jakarta): deploy the transformed wars with -PjakartaTransform` | With the property, `tomcatDeploy` deploys the transformed WARs, and `shared/lib` and the data tools get uPortal's own portlet and Pluto APIs and `jakarta.servlet` |
| `build(tomcat): check the tomcat download against its sha-512` | `tomcatSha512.<version>` in `gradle.properties`. A version without an entry installs with a warning |
| `fix(docker): copy gradle.properties.example into the cli image` | `buildSrc` reads that file, and the image didn't contain it. Every task failed there |
| `build: give the gradle daemon a heap of 1 gb` | Two CI jobs ran out of Gradle's default 512 MB, in the scan and in the transform |

After landing 36, on `build/scan-memory`:

| Commit | Change |
| --- | --- |
| `perf(scan): keep only the members that a rule names` | The scan needed more than 120 MB for uPortal's WAR and now runs in 32 MB |
| `test(tomcat): check that each tomcat version has its checksum` | `tomcatInstall` only warns about a missing checksum. This test of `buildSrc` fails when `gradle.properties.example` lacks one |

## The portal on javax stays as it is

`tomcatInstall tomcatDeploy` with uPortal 5.17.9, on the tip and on this branch, gives 40,036 files
in `.gradle/tomcat` on each side. The SHA-256 of two files differs: FeedbackPortlet's `context.xml`
and `web.xml`. The reports of the removed-API scan are the same in every overlay.

FeedbackPortlet on Tomcat 9.0.122 and on 10.1.63 answers `[COOKIE]` for its tracking modes.
basiclti-portlet, which sets none, answers `[COOKIE, URL]` on both.

## With the property

The trial's uPortal (`chore/jakarta-trial` at `913bdb51aa`), Tomcat 10.1.63 and JDK 21, on HSQLDB:

* `portalInit` passes when the scan of the uPortal overlay is left out. The scan fails on one use,
  which is correct: that WAR packages `jakarta.el-api-5.0.0.jar`. The uPortal half of the switch
  takes the jar out.
* Every portlet webapp registers. Tomcat's log has no warning about a property that it can't set.
* `tests/api`: 91 passed and 2 failed (Chromium 1243). Both failures are for `/api/v1/dlm/layout.json`,
  which uPortal repaired in `9a99c46ba5`, after the trial.

## Seeded faults

Each was put back and not committed.

| Fault | Result |
| --- | --- |
| The scan no longer maps `jakarta` names to `javax` names | `findsTheSameUsesInAWarOnJakarta` fails |
| `-PtomcatSha512.9.0.122=0000` | `tomcatInstall` stops with "Checksum mismatch" and both values |
| The `tomcatSha512` line is missing | `tomcatInstall` warns that `tomcat-9.0.122.tar.gz` is not checked, and goes on |

## The heap of the Gradle daemon

I ran the old and the new scanner in a JVM of their own with less and less memory. Both read
resource-server's WAR with 60 MB. Both need more than 120 MB for uPortal's, and 160 MB is enough. So
the change to the scanner didn't cause the failure of run 51470656490. The daemon does the scan, the
WARs, the Pluto assembler and the transform in parallel, and 512 MB is too little for all of them.

The scan kept the name of every member of about 40,000 classes. It now keeps only the names that a
rule has, and reads uPortal's WAR with 32 MB (24 MB fails). Its hits in 5.17.9's WAR and in the 15
overlay WARs are the same, line by line.

The build needs the 1 GB even with the smaller scan. I took the setting out on `build/jakarta-switch`,
and Integration run 51478309201 then ran out of heap in the transform in three jobs. `clean portalInit`
of uPortal 6 with `-Xmx1g` and G1, the collector that CI's JVM picks, on 4 processors:

| Measure | Result |
| --- | --- |
| Most in use before a collection | 630 MB |
| Most in use after a collection | 459 MB |
| Most that G1 took from the system | 662 MB |
| Full collections | 0 of 515 |

So 512 MB leaves almost nothing for new objects, and 1 GB leaves more than half.

## The tracking mode of FeedbackPortlet

I put a JSP into the deployed FeedbackPortlet that prints
`application.getEffectiveSessionTrackingModes()`, and removed it again. A context whose modes are
`[COOKIE]` neither writes a session id into a URL nor reads one from it.

## Rows in uPortal's `LOG.md`

MOD-I68, MOD-I482 and MOD-I688 to MOD-I690.

uPortal prepares for the switch on `refactor/before-jakarta`. Its tests pass on Spring 6 too, and Spring
keeps reading the error codes of SQL Server (MOD-I691).

Proposed for `build/scan-memory`:

| ID | Row |
| --- | --- |
| MOD-I? | The removed-API scan kept every member name of a WAR, more than 120 MB for uPortal's. It now keeps only the names that its rules use, 32 MB. The build still needs the heap of 1 GB: with G1 it has up to 459 MB in use after a collection. |
