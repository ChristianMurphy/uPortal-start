# Before the switch to Jakarta

Branch `build/before-jakarta` in uPortal-start, from `feat/uportal-6` at `89480b3`. uPortal has no
branch of this name, so CI builds `feat/uportal-6`. It contains the parts of P6-2 that leave a
portal on `javax` as it is. The switch itself is on `build/jakarta-switch`.

## What wasn't tested

* `tests/jakarta/deploy-check.sh` wasn't run again.
* `-PjakartaTransform` has no CI run. It needs a uPortal on `jakarta.servlet`, which the switch brings.

## Commits

| Commit | Change |
| --- | --- |
| `build(scan): read a jakarta war with the rules for javax` | The removed-API scan looked for `javax` names only. It would have passed every jakarta WAR, because it found nothing in it |
| `fix(feedback): keep session ids out of urls without a tomcat setting` | The overlay's `web.xml` sets the tracking mode `COOKIE`. Its `context.xml` no longer sets `disableURLRewriting`, which Tomcat 10 removed |
| `build(jakarta): deploy the transformed wars with -PjakartaTransform` | With the property, `tomcatDeploy` deploys the transformed WARs, and `shared/lib` and the data tools get uPortal's own portlet and Pluto APIs and `jakarta.servlet` |
| `build(tomcat): check the tomcat download against its sha-512` | `tomcatSha512.<version>` in `gradle.properties`. A version without an entry installs with a warning |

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

## Proposed LOG rows

| ID | Row |
| --- | --- |
| MOD-I? | The removed-API scan knew only `javax` names, so it would have passed uPortal's WAR after the switch without checking it. It now reads `jakarta` names with the same rules. In the trial's WAR it found `jakarta.el-api-5.0.0.jar`, which Tomcat provides. |
| MOD-I482 | Fixed in uPortal-start (`build/before-jakarta`): FeedbackPortlet's overlay sets the tracking mode in `web.xml`. |
| MOD-I68 | `server.xml` already says `compressibleMimeType`. With MOD-I482, both settings are done. |
