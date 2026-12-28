# Handoff: nightly-failures (the nightly sets of 2026-11-10)

## Report

Done, apart from the header baselines (see the end of this section). All nine failed jobs are
triaged (summary below).

Fixed in uPortal-start on this branch: the equivalence harness for oracle-xe-21 (`test(db)`), the
Firefox password manager check (`test(e2e)`), and the upload of failed browser jobs' results
(`ci`). Fixed in uPortal by the uPortal session: PAGS export on Oracle (79707c0), dbMigrate on
Oracle `LONG` columns (009351a), the RTL select arrow on Firefox and WebKit (0eb93d0), all on its
`fix/nightly-failures`; and a new finding, `ORA-00960` from an Oracle source into SQL Server, on
`fix/code-page-scan-order-r2` (73594fdfd).

Proven:

- Migration equivalence nightly run 47533546049: the oracle-xe-21 copy skips 5.17's export and
  reaches dbMigrate.
- Integration nightly run 47535788504: Firefox (368 passed, none failed) and WebKit pass with the
  RTL and password manager fixes; XE into oracle-23 and mysql-9.7 pass with the `LONG` fix.
- Integration nightly runs 47573931522 and 47577150697: with the 5.17 search size restored, every
  desktop snapshot passes, within the 1 % tolerance (section 8).

Not proven yet, held by the coordinator while the runners are busy: the PAGS fix (needs a Migration
equivalence nightly with uPortal `fix/nightly-failures`), XE into hsqldb and the other XE pairs
cancelled in 47535788504, XE into sqlserver-2025 with `fix/code-page-scan-order-r2`, and the
mariadb-12.3 Playwright job that hit a Maven Central 429.

Visual baselines: `test(visual)` re-records the three phone baselines whose only change is the
header, from Integration nightly run 47577150697 on staging/landing-20 (with the 1.4 component
scale). The phone maximised portlet baseline is not re-recorded: its links are underlined now, which
isn't explained. The tab label shift is under the tolerance and not measured (section 8).

## Scope

The branch is `fix/nightly-failures` in uPortal-start. It covers the failed jobs of the nightly
sets run by hand on 2026-11-10 on `ccr-43ba0785-hzlrj5` (uPortal-start `39ca4859`, uPortal
`7b247949`):

- Migration equivalence run 42823124306 (15 jobs, 4 failed)
- Integration run 42823115932 (63 jobs, 5 failed, none left queued: 57 passed, 1 skipped)
- uPortal CI run 42823091920 (read by the coordinator, see section 10)

This note should be on a uPortal branch of the same name. That repository couldn't be added to
the session (the permission check refused it), so the note is here and nothing is pushed to
uPortal.

All the logs were still there. The four failed Migration equivalence jobs failed the same way in
the October nightly runs 38120962016, 38128100470 and 38145972180, so none is new since October.

## Why the nightly sets didn't run for a month

Both workflows have a `schedule` trigger, but GitHub runs a schedule only on the default branch.
The default branch of ChristianMurphy/uPortal-start is `master`, which has only `CI.yml`. The
repository has no scheduled run at all (`actions/runs?event=schedule`: 0). The nightly sets run
only when someone starts them with `nightly=true`.

## Summary

| Job | Cause | Kind | Fix |
| --- | --- | --- | --- |
| Migration: In place: oracle-23 | 6.0's PAGS export fails on the empty test values that Oracle stores as NULL | product, uPortal (also in 5.17) | uPortal `fix/nightly-failures` (79707c0) |
| Migration: Copy: sqlserver-2019 to oracle-23 | the same | product, uPortal | the same |
| Migration: Copy: oracle-xe-21 to hsqldb | `family oracle-xe-21` was `oracle-xe`, so the MOD-I200 skip of 5.17's export didn't apply | harness, uPortal-start | `test(db)` commit; then it meets the PAGS bug |
| Migration: Copy: mariadb-10.6 to sqlserver-2025 | 6.0 keeps SQL Server's `varchar` columns until the 6.0 schema step (MOD-D44); dbMigrate refuses 17 columns with text outside windows-1252 | known product gap, as designed | none: the job shows the gap on purpose |
| Integration: G-migrate: oracle-xe-21 to hsqldb | dbMigrate's length check runs `LENGTH()` on an Oracle `LONG` column | product, uPortal-db-migrate | uPortal `fix/nightly-failures` (009351a, test in 2388b2c) |
| Integration: G-migrate: oracle-xe-21 to sqlserver-2025 | Oracle XE didn't start: `ORA-00442` single instance violation | infrastructure, intermittent | none |
| Integration: G-migrate: oracle-xe-21 to sqlserver-2025, on this branch | once XE started, dbMigrate failed on a source query: `ORA-00960` ambiguous column naming | product, uPortal-db-migrate, found on 2026-12-05 | uPortal topic `fix/code-page-scan-order-r2` (73594fdfd) |
| Integration: Browsers: firefox, webkit | `up-popular-portlets` in ar-XB: the select arrows stay on the right, because `:lang(ar)` doesn't match inside a shadow root on Firefox and WebKit | product, uPortal web components | uPortal `fix/nightly-failures` (0eb93d0) |
| Integration: Browsers: firefox | the password manager check read the `autocomplete` property, which Firefox leaves empty | test | `test(e2e)` commit |
| Integration: Browsers: visual, search control | the header search is the `up-search` component since `e1f63ac` (MOD-D18), recorded after the baselines (`a7e9630`); now about 24 px tall with 11 px text | stale baseline; the size is with the owner | `ci` commit keeps the images; no re-baseline until the owner answers |
| Integration: Browsers: visual, tab labels | about 4 px further right on every page | not explained; under the 1 % tolerance with the restored search (run 47573931522), so not proven gone | none; listed in "Not done" |
| Integration: Browsers: visual, footer underlines | the footer links of the maximised portlet page are underlined differently | not explained; still there on the phone (run 47577150697): content and footer links are underlined | phone baseline not re-recorded; listed in "Not done" |
| Integration: Browsers: visual, phone baseline | the old phone baselines are broken: the navigation bar covers the "uPortal" title; the new header is correct | stale, broken baseline | `test(visual)` re-records three of them from run 47577150697 |

Oracle is in four of the five database failures. Three share one cause, Oracle's empty string is
NULL, once the harness bug is fixed: the two oracle-23 jobs, and the copy from oracle-xe-21 into
hsqldb, which carries the NULLs over. The fourth (G-migrate into hsqldb) is a different dbMigrate
bug, and the fifth (into sqlserver-2025) is the runner.

## 1. PAGS export on Oracle

### Evidence

Job 129857184637 (In place: oracle-23), `new-export.log`, the same in 129857184887:

```text
FAIL: pags-group - All Users (PAGS)
java.lang.IllegalArgumentException: Adding text to an XML document must not be null
	at org.dom4j.DocumentFactory.createText(DocumentFactory.java:174)
	at org.dom4j.tree.AbstractElement.addText(AbstractElement.java:899)
	at org.apereo.portal.groups.pags.dao.jpa.PersonAttributesGroupTestDefinitionImpl.toElement(PersonAttributesGroupTestDefinitionImpl.java:152)
	...
2 failed: FAIL: pags-group - All Users (PAGS); FAIL: pags-group - Authenticated Users
```

`data/base/pags-group/All_Users.pags-group.xml` has `<attribute-name></attribute-name>` and
`<test-value></test-value>` (the `AlwaysTrueTester` needs neither). Oracle stores `''` as NULL, so
the getters return null and `addText(null)` throws.

### Is it new in 6.0?

No. The 5.17.9 jar from Maven Central (`uPortal-groups-pags-5.17.9.jar`, `javap -c`) has the same
`toElement`: `addText(getAttributeName())`, `addText(getTesterClassName())`,
`addText(getTestValue())`, with no null check. 5.17's export on Oracle was never compared (it
stops earlier on the layout profiles, MOD-I200), so the bug wasn't seen. It matters to sites: every
site has "All Users (PAGS)", so `dataExport` of PAGS groups fails on Oracle in 5.17 and in 6.0.

### Fix (uPortal 79707c0)

In `PersonAttributesGroupTestDefinitionImpl.toElement`, write an empty element for a null value,
for example `addText(Objects.toString(getAttributeName(), ""))` and the same for the test value,
with a unit test that builds a test definition with null values. The import already reads an
empty element back as `''`, so the export then round-trips. A failing-then-passing run is the
Migration equivalence nightly set on the uPortal branch: In place: oracle-23 must get past
`dataExport`. It may then show other differences on Oracle (there is no `vendors/oracle.diff`
yet), because no run has compared a 6.0 export on Oracle with the reference.

## 2. The Oracle XE source in the equivalence copies (fixed)

Job 129857184897 (Copy: oracle-xe-21 to hsqldb) failed in "5.17 on oracle-xe-21: dataExport":

```text
17 failed: FAIL: profile - academics-lo|default; FAIL: profile - admin-lo|default; ...
Caused by: groovy.lang.MissingMethodException: No signature of method: com.sun.proxy.$Proxy170.getStylesheetDescriptor() is applicable for argument types: (BigDecimal) values: [1]
```

That is MOD-I200, which `equivalence.sh` handles by skipping 5.17's export when the source is
Oracle. The skip tests `family "$SOURCE" = oracle`, and `family` cut the name at the first
`-<digit>`, so `oracle-xe-21` was `oracle-xe`. The fix maps the edition away;
`family` now gives `oracle` for both Oracle names and is unchanged for the others (checked for
every file in `tests/db/vendors`).

Evidence of the fix: Migration equivalence nightly run 47533546049 on this branch, job
145716737604. 5.17 no longer exports (the summary row says "not exported (MOD-I200)"), and the job
gets to dbMigrate. It fails there on the dbMigrate bug of section 4, on another `LONG` column:

```text
ERROR: StatementCallback; bad SQL grammar [SELECT COUNT(*) FROM "UPORTAL"."NEWS_PARAMETER" WHERE LENGTH("NEWS_PARAMETER_VALUE") > 16777216] / ORA-00932: inconsistent datatypes: expected CHAR got LONG
```

Once dbMigrate is fixed, I expect 6.0's export on hsqldb to meet the PAGS bug of section 1, because
the copy keeps Oracle's NULLs.

## 3. MariaDB into SQL Server 2025

Job 129857184775, `db-migrate.log`:

```text
Plan: 90 tables (2199 rows) in 4 foreign-key levels, 49 generators, 0 excluded, 17 errors, 0 warnings
ERROR: Target column UP_GROUP.GROUP_NAME holds windows-1252 only, but 3 source rows of up_group.GROUP_NAME have other characters: the one with GROUP_ID = 61 has U+7814
... (17 columns)
```

This is the design, not a regression. `docs/migration-equivalence.md` says that a copy into SQL
Server uses the fixture unchanged "so it shows whether 6.0 on SQL Server keeps text outside
windows-1252", and `tests/api/portlet-list.spec.ts` records that 6.0 keeps the `varchar` columns
until the 6.0 schema step (MOD-D44). dbMigrate refusing the copy, rather than writing `?`, is the
right behavior. I didn't change the job: making it pass would mean converting the fixture for the
target too, which would hide the gap. The owner may want to mark it as an expected failure until
MOD-D44 lands, so that the nightly set can go green; that is not my call.

## 4. G-migrate: oracle-xe-21 to hsqldb

Job 129858509347, dbMigrate:

```text
ERROR: StatementCallback; bad SQL grammar [SELECT COUNT(*) FROM "UPORTAL"."TOPIC" WHERE LENGTH("DESCRP") > 16777216] / ORA-00932: inconsistent datatypes: expected CHAR got LONG
```

dbMigrate checks that no source value is longer than the target column. HSQLDB's long text type
holds 16777216 characters, so the check runs for this target only; the other oracle-xe-21 pairs
passed. `TOPIC.DESCRP` (Announcements) is a `LONG` column on Oracle, and Oracle can't apply
`LENGTH()` to `LONG`. The equivalence copy into hsqldb (section 2) fails the same way on
`NEWS_PARAMETER.NEWS_PARAMETER_VALUE`, so the fix must cover every `LONG` column, not one table.
This is a bug in uPortal-db-migrate (uPortal repository). Proposed fix: skip
the length query for Oracle `LONG` and `LONG RAW` columns (their data can only be read row by row),
or measure them while copying. A `LONG` holds at most 2 GB, so the copy can still fail for a value
over the target's limit, and then the copy's own error names the row. The uPortal session fixed it by column type
(009351a, test in 2388b2c); XE into oracle-23 and mysql-9.7 pass with it (run 47535788504).

## 5. G-migrate: oracle-xe-21 to sqlserver-2025

Job 129858509595: `dbWait` waited 600 s for a listener, and the container had exited:

```text
uportal-dbh-oracle-xe-21: exited, exit code 186, OOM killed false
ORA-00442: Oracle Database Express Edition (XE) single instance violation error
ORA-27300: OS system dependent operation:read failed with status: 3
ORA-27301: OS failure message: No such process
ORA-27302: failure occurred at: sxecheck2
```

The same image started in the five other oracle-xe-21 G-migrate jobs of the run, two of them on
the same `ubuntu-26.04` image as this one, and in the equivalence copy. No code of ours runs
before the database starts, so this is the runner: once in 7 XE starts that day.

On this branch the pair got further. In Integration nightly run 47535788504 (uPortal 3e99142),
job 145724690106, XE started and the source and target were set up; dbMigrate then failed after
reading both schemas, before it copied a table:

```text
[db-migrate] Reading the target schema: target jdbc:sqlserver://localhost:15435;databaseName=uportal;encrypt=false as sa
ERROR: ConnectionCallback; bad SQL grammar [] / ORA-00960: ambiguous column naming in select list
0 tables, 0 rows copied in 0.0 s, verified in 0.0 s (total 20.8 s)
```

The error is Oracle's, so a query on the source failed. It happens only with a SQL Server target:
in the same run the same source went into oracle-23 (job 145724690093) and mysql-9.7 (job
145724690122), and both passed. The log has no stack trace and no SQL. The uPortal session found the
query: `TargetCodePageChecks.scan` in uPortal-db-migrate, the check that source text fits the
target's code page, which runs only for a SQL Server target. It selects the primary key columns
and the text column and orders by the key names. When the text column is itself the primary key
(`UP_SEQUENCE.SEQUENCE_NAME`, for one), the same name is selected twice, and Oracle refuses to
order by it; MySQL, MariaDB and HSQLDB accept it. Their fix orders by position, with a test that
fails on the old code, on its own uPortal topic `fix/code-page-scan-order-r2` (73594fdfd). Before today this pair
never reached dbMigrate, so it isn't a regression from the `LONG` fix. The run was cancelled at
18:55 UTC, so XE to hsqldb, mariadb-12.3 and postgres-18 have no result; the two passing pairs
prove the `LONG` fix on the XE source.

## 6. Browsers: firefox and webkit, the select arrows in ar-XB

Both jobs, all three attempts, `tests/ux/i18n/pseudo-locales.spec.ts:216`:

```text
Error: select arrows
+   "select#days: calc(100% - 7.5px) 50%",
+   "select#page-size: calc(100% - 7.5px) 50%",
```

The component's stylesheet (`webcomponents/assets/shared-*.js` in the uPortal war of today's
build `127ab445`) puts the arrow on the left with

```css
select.form-control:is(:lang(ae),:lang(ar),...,:lang(yi)){--control-select-bg-position:left .75rem center}
```

inside the shadow root. On a page with `<html lang="ar-XB" dir="rtl">` and a select inside a
shadow root (Playwright 1.64 in this session):

| Engine | `:lang(ar)` in the shadow root | arrow | `:dir(rtl)` in the shadow root |
| --- | --- | --- | --- |
| Chromium 158 | matches | `7px` (left) | matches |
| Firefox 157 | doesn't match | `calc(100% - 7px)` (right) | matches |

WebKit didn't start in this session (missing host libraries), but its CI result is the same as
Firefox's. So Arabic and Hebrew users on Firefox and Safari get the arrow over the start of the
selected text. It is a product bug in the uPortal web components, and the test is right. The fix
(uPortal 0eb93d0) uses `:host([dir='rtl']) select.form-control`: the component sets `dir` on its
host element, and Vite's minifier leaves that selector as it is, while it lowered `:dir(rtl)` to the
`:lang()` list.

Result with the uPortal fix (0eb93d0, `:host([dir='rtl'])`): in Integration nightly run
47535788504, built on uPortal 3e99142, `up-popular-portlets in ar-XB` passed on its first attempt in
Browsers: firefox (job 145724689578) and Browsers: webkit passed (job 145724689476).

## 7. Browsers: firefox, the password manager check (fixed)

`tests/ux/smoke/self-edit-account-component.spec.ts:296`, all three attempts: every
`autocomplete` came back `""`, for example `- "autocomplete": "username"` `+ "autocomplete": ""`.
The inputs were found by `input[autocomplete="username"]` in the same call, so the attribute was
set. In the same session, Firefox 157 gives `input.autocomplete === ""` and
`getAttribute("autocomplete") === "username"` for `<input autocomplete=username>`; Chromium gives
`"username"` for both. The check now reads the attribute, as a password manager does.

Evidence of the fix: Integration nightly run 47535788504 on this branch (uPortal 3e99142), job
145724689578, Browsers: firefox: the check passed on its first attempt, and the job passed with
368 tests and none failed.

## 8. Browsers: visual

All ten snapshots failed, so no single page changed:

| Project | Page | Pixels different |
| --- | --- | --- |
| desktop and phone | guest-welcome, student-home, admin-home, admin-portlet-manager, student-maximized-portlet | 2 % to 33 % |

Run 42823115932 kept no images. Integration nightly run 47535788504 on this branch (uPortal
3e99142) fails the same ten snapshots and uploads them (artifact `integration-browsers-visual`, job
145724689470). The expected, actual and diff images show the same changes on every page:

- The header search. The baseline has a full-width field (about 34 px tall, 15 px text, an icon
  button), level with the title. Now it is a small field with a "Search" button (about 24 px tall,
  about 11 px text) near the top of the header. This is the whole red area in the desktop diffs.
- The tab labels sit about 4 px further right.
- On the maximised portlet page, the footer links are underlined differently.
- On the phone, the baseline itself is broken: the navigation bar covers the "uPortal" title. The
  new header has a menu button, the whole title and the small search, so the change is the large
  pixel count (19 % to 33 %).

The search change is intended. The snapshots were recorded at 02:56 UTC on 2026-10-11 (`a7e9630`),
and `e1f63ac` (authored 06:14 that day, "render search as web component channels", MOD-D18) made the
header search the `up-search` web component, which replaces the Search portlet in 6.0. The small
size is the component's own style (`up-search-box` uses `--font-size-sm`, per the uPortal session).
The new phone header is better than the baseline. I can't explain the 4 px tab shift or the footer
underlines from this repository; they may come from the same landing.

So the baselines are stale, not the page. I did not re-baseline yet: the tab shift and the
underlines aren't explained, and the size of the search control (about 24 px tall, 11 px text, under
the 44 px usually asked of touch targets, and iOS zooms into fields with text under 16 px) is worth
a decision. The cheap way to re-baseline is to commit the `*-actual.png` files of job 145724689470:
they come from the same runner image and configuration as a recording run. Otherwise
`tests/visual/fetch-snapshots.sh` records them from the next nightly run with the old ones deleted
(docs/browser-a11y-tests.md).

The owner chose to restore the 5.17 search size, then re-record the baselines. uPortal
`fix/header-search-look` does that. Integration nightly run 47573931522 on staging/landing-19
(uPortal-start dc57b8ce04), job 145843525195, measured it against the 5.17 baselines:

- All five desktop snapshots and the phone guest page pass. A pass only means under 1 % of the
  pixels differ, and a passing test keeps no images, so this does not show that the tab label shift
  (about 480 pixels, 0.05 %) and the footer underlines are gone. The phone maximised portlet page
  shows the underlines are still there (below).
- The four other phone snapshots still fail, all in the header. Rows 8 to 88: the broken old
  baseline (the navigation bar over the title). Rows 179 to 212: the search field is 32 px tall in
  both, its left edge is 1 px further in, its corners are rounded and the magnifier icon differs.

Baselines from this run could go stale: landing 20 scales the web components by 1.4 on every page,
so the coordinator dispatched the recording run on staging/landing-20. Integration nightly run
47577150697 (uPortal-start e0dd3686bc, uPortal 5b1acbedc0), job 145863765259, fails the same four
phone snapshots in the same places. Its phone images differ from landing 19's in about 40 pixels,
at the search field's corners, so the scale hardly changes the header.

What the four phone failures are, against the 5.17 baselines:

- student-home, admin-home, admin-portlet-manager: only the header (rows 8 to 88, the broken old
  baseline; rows 179 to 212, the search field details above). The `uPortal-start` commit
  `test(visual)` re-records these three from the run's actual images.
- student-maximized-portlet: the header, and also the links of the static content and the footer
  ("uPortal", "Apereo", the Welcome, Academics, LMS and Campus links, "Powered by uPortal") are now
  underlined; in 5.17 they were not. That is the footer underline finding, so this baseline is not
  re-recorded. It is listed in "Not done".

The tab label shift can't be checked from these runs: the phone header has no tabs, and desktop
passes without keeping images. To measure it, a run would need to keep the actual images of passing
tests, or the threshold would need to be tightened for one run.

## 9. Which sets to add to staging

Cost from the 2026-11-10 runs (runner minutes, the sum of the jobs' times):

| Set | Jobs | Runner minutes | Caught |
| --- | --- | --- | --- |
| Migration equivalence, nightly (all) | 12 | 84 | the Oracle PAGS bug, the XE harness bug, the SQL Server gap (known) |
| of which In place: oracle-23 | 1 | 6 | the Oracle PAGS bug |
| G-migrate, nightly (all pairs) | 36 | 400 | the dbMigrate `LONG` bug, one runner failure |
| of which oracle-xe-21 to hsqldb | 1 | 10 | the dbMigrate `LONG` bug |
| Browsers: firefox and webkit | 2 | 46 | the RTL arrow bug, a test bug |
| Browsers: visual | 1 | 7 | not known yet |

My advice: add "In place: oracle-23" and "G-migrate: oracle-xe-21 to hsqldb" to the staging set
(16 runner minutes, two real bugs that no staging job covers today), and keep the rest nightly.
The full G-migrate set costs about five times the rest together and found one bug that the single
pair finds. Firefox could go to staging too (23 minutes) once the RTL fix lands, since it is the
only job that sees engine differences. Whatever the choice, the nightly sets need something that
actually starts them, because the schedule never fires (see above).

## 10. uPortal CI run 42823091920: Commit messages

The coordinator read the run: only "Commit messages" failed, and every build job passed. A manual
run checks the whole history, which holds commits from before the rules. My advice is to narrow the
range on `workflow_dispatch` rather than skip the job: check the same range a push to the branch
checks (the commits since the branch left `master`), so a manual run still checks the branch's own
commits. I couldn't read the workflow, so I can't give the exact change.

## 11. For upstream

Only the PAGS bug is in an upstream release. uPortal-db-migrate isn't published on Maven Central,
and `up-popular-portlets` calls `/api/v6-0/`, so those two are 6.0 only.

A report for uPortal-Project/uPortal could say:

> **dataExport of PAGS groups fails on Oracle**
>
> On Oracle, `./gradlew dataExport -Dtype=pags-group` fails for "All Users (PAGS)" and
> "Authenticated Users", which every site has: `IllegalArgumentException: Adding text to an XML
> document must not be null` at `PersonAttributesGroupTestDefinitionImpl.toElement`. Their test
> uses `AlwaysTrueTester` with an empty attribute name and test value. Oracle stores an empty
> string as NULL, so the getters return null and dom4j refuses `addText(null)`. Seen in 5.17.9,
> the latest release (checked in the jar on Maven Central). Fix: write an empty element when the
> value is null, so the export reads back as the import wrote it.

## Not done

- Visual: the link underlines on the maximised portlet page (still failing on the phone) and the
  4 px tab label shift (under the desktop tolerance) are not explained. The phone
  `student-maximized-portlet` baseline stays as it was, broken header included, until that is
  decided.

- uPortal: the permission check refused both adding the repository and cloning it here. A session
  in uPortal made the three product fixes on its branch `fix/nightly-failures` (79707c0, 009351a,
  0eb93d0; head 2388b2c), and the `ORA-00960` fix on `fix/code-page-scan-order-r2` (73594fdfd).
- Not proven yet, held by the coordinator while the runners are busy: the PAGS fix (a Migration
  equivalence nightly with uPortal `fix/nightly-failures`), XE into hsqldb, mariadb-12.3 and
  postgres-18 (cancelled in 47535788504), XE into sqlserver-2025 with
  `fix/code-page-scan-order-r2`, and the Playwright: mariadb-12.3 job that hit a Maven Central
  429.
- G-index run 47533541268 on this branch failed in Build uPortal: Maven Central answered 429 Too
  Many Requests. Infrastructure, not re-run.

## Proposed LOG rows

| ID | Row |
| --- | --- |
| MOD-I471 | The nightly sets never ran on schedule: GitHub runs `schedule` only on the default branch (`master`), which has only `CI.yml`. They ran only by hand (2026-10-11, 2026-11-10) |
| MOD-I462 | PAGS `dataExport` fails on Oracle for every site: the empty attribute name and test value of "All Users (PAGS)" are NULL on Oracle, and `PersonAttributesGroupTestDefinitionImpl.toElement` adds null text. In 5.17.9 too. Fixed in uPortal `fix/nightly-failures` (79707c0) |
| MOD-I472 | Equivalence copies from oracle-xe-21 ran 5.17's export, which MOD-I200 skips on Oracle: `family` gave `oracle-xe`. Fixed in uPortal-start (`test(db)`); run 47533546049 then reached dbMigrate and met the `LONG` bug on `NEWS_PARAMETER.NEWS_PARAMETER_VALUE` |
| MOD-I463 | dbMigrate into HSQLDB fails on an Oracle source: its length check calls `LENGTH()` on `LONG` columns (`TOPIC.DESCRP`, `NEWS_PARAMETER.NEWS_PARAMETER_VALUE`; ORA-00932). Fixed by column type in uPortal `fix/nightly-failures` (009351a) |
| MOD-I464 | `up-popular-portlets` keeps the select arrow on the right in RTL on Firefox and WebKit: the stylesheet flips it with `:lang()`, which doesn't match in a shadow root there; Vite's minifier had lowered the source's `:dir(rtl)` to that list. Fixed in uPortal `fix/nightly-failures` with `:host([dir='rtl'])` (0eb93d0) |
| MOD-I521 | dbMigrate from Oracle into SQL Server fails before copying: a source query that runs only for a SQL Server target gets `ORA-00960` (ambiguous column naming). `TargetCodePageChecks.scan` orders by a primary key column it also selects as the text column (`UP_SEQUENCE.SEQUENCE_NAME`). Found once oracle-xe-21 got past ORA-00442 (run 47535788504, job 145724690106). Fixed by ordering by position in uPortal `fix/code-page-scan-order-r2` (73594fdfd), not on this topic |
| MOD-I473 | The password manager check read the `autocomplete` property, empty on Firefox; it reads the attribute now (uPortal-start `test(e2e)`) |
