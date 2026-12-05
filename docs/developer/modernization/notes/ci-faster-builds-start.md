# Faster and steadier CI in uPortal-start (`ci/faster-builds`)

## Report

Branch `ci/faster-builds` in uPortal-start, from `feat/uportal-6` at `56c8c36c9`. The uPortal
half is the branch of the same name in uPortal (another session). Seven commits, each with its
own reason and numbers. The uPortal half's three patches for this repository (reference branch
`ci/faster-builds-handoff`) are folded in: see "The handoff patches". Status: in progress, the proof run is waiting for runners.

Ranked by runner minutes saved per day, at about 40 topic pushes a day:

| # | Commit | What | Saves |
| --- | --- | --- | --- |
| 1 | `ci: let a topic push skip slow jobs that passed for its tree` | Port of the uPortal half's rule (item 6) | About 115 runner minutes for each topic push whose tree and uPortal commit already passed |
| 2 | `ci: seed topic and staging Gradle homes from integration` | Item 2 | About 7 runner minutes for each new branch, and the 429 failures from Maven Central: 2 jobs on 2026-12-05 |
| 3 | `ci: skip G-index's seeded faults on topic pushes that keep the audit`, then `ci: run the light G-index on a topic push` | Item 5 | About 24 of the 39 minutes of each topic G-index job (the suite, median 20.4 minutes, and the faults, 238 s), about 400 runner minutes a day; a persistence push's floor drops from 40 minutes to the Playwright jobs' 18 |
| 4 | `ci: wait for Integration's uPortal build of the same push` | Item 1 | 57 % fewer uPortal builds (each one goes to Maven Central without a cache); no runner minutes |
| 5 | `ci: give the Playwright install a time limit and one more try`, then `ci: run the browser install through install-browsers.sh` | Item 3 | A hung install costs 15 minutes at most instead of up to 58 (3 jobs on 2026-11-10) |
| 6 | `ci: run at most 4 nightly G-migrate pairs at once`, then `ci: run at most 6 G-migrate pairs at once in every set` | Item 4 | A push during a nightly run no longer waits behind 36 pairs (88 minutes instead of 24 on 2026-11-10) |
| 7 | `ci: never cancel a run on a staging branch` | Item 7 | 5 staging runs cancelled before they recorded a marker |
| 8 | `fix(g-index): fail the deploy step when Gradle fails` | MOD-I353 | 8 minutes of each failed G-index deploy, and the cause in the log |

Item 5, G-index on topic pushes: option B below, which the coordinator approved with conditions.
Proof runs and what is still unproven: see "Proof runs".

## Measurements (2026-11-08 to 2026-12-05)

From the Actions API of uPortal-start: 458 runs and 2,954 jobs created from 2026-11-08 06:36 UTC
to 2026-12-05 15:40 UTC. The runs fall on four days: 2026-11-08 (215), 2026-11-09 (50),
2026-11-10 (133) and 2026-12-05 (60 by 15:40). No scheduled run happened: a schedule runs on the
default branch (`master`), which doesn't have these workflows, so every nightly set was a manual
run.

Runs by workflow and kind of push, minutes from start to end of the passing and failing ones:

| Workflow | Kind | Runs | Cancelled | Failed | Median | p90 |
| --- | --- | --- | --- | --- | --- | --- |
| CI | topic | 60 | 6 | 5 | 5 | 19 |
| CI | integration | 14 | 0 | 0 | 7 | 9 |
| Integration | topic | 61 | 8 | 17 | 24 | 38 |
| Integration | integration | 14 | 0 | 4 | 30 | 46 |
| Integration | staging | 8 | 5 | 0 | 35 | 68 |
| Integration | manual | 9 | 1 | 3 | 28 | 165 |
| G-index | topic | 61 | 6 | 2 | 1 | 50 |
| G-index | integration | 14 | 0 | 0 | 44 | 78 |
| Migration equivalence | topic | 58 | 6 | 4 | 14 | 41 |
| HTTP replay | topic | 59 | 4 | 7 | 6 | 21 |

The longest jobs of a topic push, median minutes (runs):

| Job | Median | p90 | Runs on topic pushes | Runner minutes on topic pushes |
| --- | --- | --- | --- | --- |
| G-index: postgres-18 at 0.01 | 38.8 | 41.6 | 23 of 54 (the change check skipped 28) | 783 |
| Playwright: hsqldb | 18.0 | 21.7 | 55 | 858 |
| Playwright: postgres-18 | 17.3 | 21.5 | 49 | 812 |
| Cluster: two nodes | 11.1 | 11.6 | 49 | 516 |
| Copy (Migration equivalence) | 9.4 | 10.3 | 59 | 421 |
| G-migrate (one pair) | 8.1 | 10.3 | 55 | 403 |
| In place: postgres-18 | 7.9 | 9.5 | 49 | 375 |
| Playwright: hsqldb, CAS | 6.8 | 8.0 | 55 | 312 |
| Replay against 5.17 | 5.4 | 6.3 | 33 | 152 |
| CI ubuntu cell | 4.2 | 4.6 | 55 | 198 |

A topic push costs about 115 runner minutes, and about 155 when G-index runs. The G-index job
spends 34 minutes in one step (job 145691213341): deploying (5 minutes), loading 3.26 million rows
(4 minutes), the whole Playwright suite as the workload (20.5 minutes), the driver (4 minutes) and
the audit; then the seeded faults take 4 more.

### Waiting for a runner

Median and 90th percentile minutes from a job's creation to its start: 2026-11-08 0.0 and 5.8,
2026-11-09 0.9 and 7.1, 2026-11-10 2.2 and 30.2 (maximum 139), 2026-12-05 0.0 and 4.5. The bad day
is the day of the nightly run 42823115932, whose 36 G-migrate pairs (419 runner minutes) were
queued at once. The push run 42834357600, started an hour later, took 88 minutes from its first
pair to its last instead of the usual 24.

### Cancelled runs

50 of 458 (11 %, not one in five). 30 were superseded by a newer push to the same branch, a median
of 17 s after that push. 20 were cancelled by hand: proof runs of `ci/semantic-proof`,
`staging/landing-semantic-proof` and the `ccr-…-landing-ci-test*` branches, and one manual run.
5 of the superseded runs were on the staging branch `ccr-43ba0785-hzlrj5-landing-ci-test`: the old
staging prefix starts like an old topic name, and the new one has a slash, so the cancel rule took
both for topic branches. A macOS job cancelled before its first step isn't in this window.

### Failures from causes outside the change

| Cause | Jobs | When |
| --- | --- | --- |
| Gradle wrapper download from services.gradle.org, timeout or 504 | 34 | 2026-11-08, before the `gradle-download` fix |
| Maven Central 429 | 2 (145715879601 Build uPortal, 145702668125 DB harness: mysql-9.7) | 2026-12-05 |
| `npx playwright install --with-deps chromium` hung in apt-get update until cancelled | 3 (129639358458, 129639358418, 129648388820) | 2026-11-10 |
| Tomcat didn't start (G-index) | 1 (128682000822) | 2026-11-08 |

The 429 also reached this session's own `./gradlew` on 2026-12-05: Maven Central limits by address.

### The same work done twice

* uPortal builds: 168 builds ran the "Build and install uPortal" step (3 minutes each, 461 runner
  minutes). Grouped by push, 96 of them built a commit that another workflow of the same push was
  building: the four workflows start together, so none finds the others' artifact.
  `find-uportal-build.sh` reused an earlier build in 93 jobs.
* Gradle cache: the first push of a branch finds no cache ("Basic caching did not find an entry
  to restore", job 145702668034). Its "Initialize portal" step took a median of 188 s in 23 first
  pushes against 144 s in 27 later ones. Each branch then saves its own 1.2 GB entry (job
  145718309703 sent 1,208,537,239 bytes) into the repository's 10 GB.
* Trees: of 83 Integration push runs, 32 tested a uPortal-start tree that an earlier push had
  already tested. Today's topic pushes are mostly the integration tip, pushed to test the uPortal
  branch of the same name, so the key (which covers the uPortal commit) matches far less often.

## What each commit does

1. Staging never cancelled. Every workflow's `cancel-in-progress` leaves out `staging/landing-`
   and the old `ccr-43ba0785-hzlrj5-landing-` prefix, Workflow lint gets the same rule, and
   `branches.test.sh` checks the line in every workflow.
2. Playwright install. The local action `.github/actions/playwright-browsers` caches the browsers
   by Playwright version and runs `.github/scripts/install-browsers.sh` (handoff patch 0002): 300 s
   a try, at most three tries, every process of a stopped try killed. Only the install is tried
   again. The log of job 129639358458 shows the hang was in apt-get update, the `--with-deps`
   part. zizmor's
   latest release asks for the new `$/` form of a local action, which the pinned actionlint 1.7.12
   rejects, so the `uses:` lines keep `./` with an inline ignore.
3. Nightly cap. The G-migrate matrix has `max-parallel: 6` (handoff patch 0003; this branch first
   had 4 for the nightly set alone). A push or staging set has 6 pairs, so only the nightly set of
   36 waits: about 70 minutes with free runners instead of 25; run 42823115932 took 155 anyway.
4. Gradle seed. On a passing push to the integration branch, `Playwright: postgres-18` resolves
   the JDBC driver of each vendor and uploads `~/.gradle/caches/modules-2` and
   `~/.gradle/wrapper/dists` as `gradle-home-seed` (5 days). The local action
   `.github/actions/gradle-seed` runs after setup-gradle in every Linux job: on a topic or staging
   branch it turns off the cache save and, when the Gradle home is empty, downloads the newest seed
   from an integration push run of this repository. `find-gradle-seed.test.sh` has 17 rows.
   Known trade-off: a staging branch now starts from the integration branch's Gradle home instead
   of resolving every dependency from Maven Central, so a dependency that can no longer be
   downloaded shows up first on a push to the integration branch, which keeps its own cache and
   resolves what that cache lacks. That is the same exposure the integration branch had before.
5. uPortal build once per push. `find-uportal-build.sh` takes `LEADER_WORKFLOW` and `HEAD_SHA`.
   G-index, Migration equivalence and HTTP replay wait for Integration's `Build uPortal` job of
   the same push when it is in progress (every 20 s, at most 6 minutes, until the job ends).
   Integration never waits. The waiting job holds a runner about as long as a build: the gain is
   fewer builds and fewer requests to Maven Central, not minutes. 8 new rows in
   `find-uportal-build.test.sh`.
6. G-index light run. `gindex-changes.sh` writes `full`. A topic push gets `false` unless it
   changes `tests/db/gindex` (the allowlist included), `tests/db/snapshots`, the G-index workflow,
   the change check, or in uPortal a SQL file, a Hibernate mapping or configuration, `orm.xml`, a
   persistence context, or a Java file that has `@Entity`, `@Table`, `@Index`, `@JoinTable`,
   `@CollectionTable` or `@NaturalId` at the topic's head (or on the integration branch, for a
   deleted file). A review found the first version, with SQL, `hbm.xml` and `orm.xml` alone, ran a
   change to an entity's index light; the coordinator chose the annotation check over matching
   `jpa` packages, which would also have caught every DAO. With `false` the job runs
   `gindex.sh --no-suite` and skips the seeded faults. The first commit skipped the faults alone;
   the second adds the suite after the coordinator's decision.
7. Topic markers (item 6). `staged.sh check` looks up markers on a topic push too. A topic trusts
   the integration branch, staging branches and its own branch; integration and staging trust no
   topic, and one topic doesn't trust another. A topic run records its marker. 13 new rows in
   `staged.test.sh`, 4 changed: a topic push now asks. I wrote this from the brief before the
   uPortal commit `0347832f5` reached me. Compared with handoff patch 0001 afterwards: the script
   and the rows match in substance, and the patch's marker job, which counts a job skipped by design
   on a topic push, is the separate commit `ci: count a job skipped by design when a topic records
   its marker`.
8. MOD-I353. `prepare()` in `gindex.sh` read `PIPESTATUS[0]` after `... | grep ... || true`, which
   holds the status of `true` when grep prints nothing. The `|| true` now sits inside the pipeline.

All 11 matrices in this repository already have `fail-fast: false`, so the uPortal half's
`fail-fast` change has nothing to do here.

## The handoff patches

* 0001, topic markers: taken. The script logic was already here; the marker job condition was new
  and is its own commit.
* 0002, `install-browsers.sh`: taken, script and table test as written, called from the
  `playwright-browsers` action, which keeps the cache by version. One implementation.
* 0003, `max-parallel`: taken as 6 for every set, in place of this branch's 4 for the nightly set.

## Item 5: G-index on topic pushes

What G-index caught in this window: nothing. 23 topic push jobs ran it (20 passed, 1 cancelled,
2 failed: 128682000822 on `tomcatStart` and 128690216397 on the Gradle download, both outside the
change), and 11 integration and 4 staging jobs passed. That is about 1,370 runner minutes for no
finding. Its earlier catches are in `g-index.md`: the R8 experiment (dropping the
`idx_up_*_grp` indexes turned the aggregation query into a full scan), the first runs that wrote
R12 to R15, and run 38130071085, where Hibernate 5.2 renumbered aliases and the allowlist stopped
matching. The coordinator's summary of the uPortal log: its findings are baseline product
findings (MOD-I184 to MOD-I189, MOD-I243), MOD-I240 was the false alarm above and will likely come
back at each Hibernate step, MOD-I306 and MOD-D55 made the change check, and no row records
G-index catching a regression that a topic introduced. The risk it guards against is a new query
without an index, or a dropped index, from a topic that touches persistence.

Options, from cheapest to dearest in coverage:

* A. Keep the rule (topic runs it when persistence paths change), without the seeded faults.
  This branch does that. About 35 minutes a run.
* B. On a topic push, run the audit without the Playwright suite (`gindex.sh --no-suite`): the
  driver, the analytics jobs and the audit, about 15 minutes. The topic push already runs the whole
  suite on PostgreSQL 18 in `Playwright: postgres-18`, though on the small dataset; the statements
  only the suite runs would be audited on staging, before the landing.
* C. G-index on staging and integration only. Every landing still passes it before it reaches the
  integration branch; the topic agent hears of a finding at landing instead of at push.

Decision (coordinator, 2026-12-05): B, on these terms. A topic push that touches persistence
runs the light form. A topic push that touches G-index's own files, its allowlist or the index
set runs the full form. The staging branch runs it in full, and its marker is needed for the
landing, so nothing lands without the full run.

Measured saving: the suite took a median of 20.4 minutes in the 12 newest passing push jobs
(18.9 to 21.1), and the seeded faults 238 s, so a light run is about 15 minutes against 39. At
about 17 topic G-index runs a day that is about 400 runner minutes a day.

What the light run still catches: a new sequential scan of a large table or a missing index on
a foreign key in the statements of the driver (logins, layout renders, tab switches, maximized
portlets, searches, the portlet-list and layout APIs, logouts, guest visits) and of the
analytics jobs, checked against the allowlist, and the catalog checks (foreign keys without an
index, duplicate and redundant indexes), which don't depend on the workload. In job 145691213341
a run without the suite captured 176 distinct statements against 379 with it. What only the full
run catches: a scan in the other 203 statements, which the suite alone runs (pages and
portlets the driver doesn't visit), and a broken audit, which the seeded faults test.

## Proof runs

Pending: the first run of the branch with every commit is queued.

## Proposed log rows

* MOD-I499: CI measured over 2026-11-08 to 2026-12-05 (458 runs): a topic push is about 115 runner
  minutes, 155 with G-index; 11 % of runs cancelled (30 superseded, 20 by hand); outside causes:
  34 Gradle download failures, 2 Maven Central 429s, 3 hung Playwright installs.
* MOD-I500: staging runs are never cancelled by a newer push (5 were).
* MOD-I501: Playwright browser install through `install-browsers.sh`, 300 s a try, three tries of
  the install alone, with the browser cache by version.
* MOD-I502: G-migrate runs at most 6 pairs at once, so the nightly set of 36 no longer takes the
  account's runners.
* MOD-I503: MOD-I353 fixed: a failed G-index deploy fails its own step.
* MOD-I504: topic and staging branches read the integration branch's Gradle home from the artifact
  `gradle-home-seed` and save no Gradle cache.
* MOD-I505: G-index, Migration equivalence and HTTP replay wait for Integration's uPortal build of
  the same push (96 of 168 builds were duplicates).
* MOD-I506: a topic push that changes persistence runs the light G-index (no Playwright suite, no
  seeded faults, about 15 minutes instead of 39); staging runs it in full and its marker is needed
  to land; a topic push that changes G-index, its allowlist, the snapshots or uPortal's index
  definitions runs it in full.
* MOD-I507: a topic push skips slow jobs whose marker it finds on the integration branch, a staging
  branch or its own branch.
