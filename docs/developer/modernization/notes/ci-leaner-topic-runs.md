# Leaner topic runs (`ci/leaner-topic-runs`)

## Report

Branch `ci/leaner-topic-runs` in uPortal-start, from `feat/uportal-6` at `86a35f05c8`. The owner
approved the change on 2026-12-05. The uPortal half (CI, DB integration, the copy tool, and
`land-push.sh`) is in uPortal, on the branch of the same name.

## What changes in uPortal-start

1. `ci: run the slow workflows on staging and integration branches only`. `Integration`, `G-index`,
   `Migration equivalence` and `HTTP replay` run on a push to `feat/uportal-6` or a staging branch
   (old names included), on the schedule, and on a manual run. A topic push runs `CI` and
   `Workflow lint`. A manual `Integration` run on a topic branch runs the workstream set, which a
   topic push used to run, as `Migration equivalence` already did (a third commit adds the input
   `full`, which gives the set of the integration branch instead); `G-index` and `HTTP replay` run
   their full form on a manual run. `branches.sh staging` prints the staging prefixes, and
   `branches.test.sh` checks the two trigger lists (the full one for `CI` and `Workflow lint`, the
   integration and staging one for the four slow workflows). The Gradle seed's message for a job
   without a seed no longer says Maven Central.
2. `ci: cancel a superseded staging run, never a manual one`. Every workflow's concurrency group is
   the workflow, the ref and the event (Migration equivalence keeps its nightly group apart), and
   cancel-in-progress is set for a push to any branch but the integration branch. So a newer push
   cancels the older push run of a topic or staging branch, the integration branch keeps every
   running run,
   and a push never cancels a manual or scheduled run. This reverses MOD-I500 for staging branches.
   `branches.test.sh` checks the rule and the group in every workflow with a push trigger for our
   branches.

## MOD-D60 and MOD-D64

MOD-D60 kept three jobs on topic pushes: Java 25, SQL Server 2025 and the query budgets. The owner
agreed on 2026-12-05 to no slow sets on topic pushes, which the coordinator records as MOD-D64,
superseding MOD-D60 for topic pushes. In uPortal-start a topic push used to run two of the three,
both in `Integration`: the `Query budgets: hsqldb` job, and the `Build uPortal` job, which builds
uPortal on the JDK its `.sdkmanrc` names (Java 25). It no longer runs either; a manual `Integration`
run on the topic, or the staging branch, runs both. SQL Server 2025 never ran on a topic push in
uPortal-start: the workstream harness and Playwright sets are PostgreSQL 18 alone.

"Never cancelled" means a running run: GitHub keeps at most one waiting run per concurrency
group, so a newer waiting run on the integration branch still replaces an older waiting one.

## The checks the agent guide asks for on a topic

The agent guide (uPortal, `docs/developer/modernization/agent-guide.md`, the table of checks) asks
for uPortal-start runs on a topic branch in four rows: web component changes (`Integration`, `CI`,
equivalence and replay runs), persistence (one `Integration` run), the copy tool (an `Integration`
run when G-migrate depends on it) and markup changes (an `HTTP replay` run where "Replay against
5.17" ran). Those runs now come from a manual run on the topic branch:

```bash
gh api -X POST repos/ChristianMurphy/uPortal-start/actions/workflows/integration.yml/dispatches \
  -f ref=<topic branch>
```

`HTTP replay` runs its replay job on every manual run, so the markup row no longer needs a push
that touches `tests/replay`. The uPortal half updates the guide.

## Proof

* Table tests: `branches.test.sh` 88 rows, every other `*.test.sh` passes; actionlint and zizmor
  are clean. A slow workflow given a `fix/**` trigger fails its trigger row; a cancel line without
  the integration exclusion fails its cancel row and the check for stray branch names.
* The push of this branch is itself a topic push: it should start `CI` and `Workflow lint` only.
  The run ids go to the coordinator with the head.

## Proposed log rows

* MOD-I561: a push to a topic branch starts `CI` and `Workflow lint` only in uPortal-start;
  `Integration`, `G-index`, `Migration equivalence` and `HTTP replay` run on the integration and
  staging branches, the schedule and manual runs. The staging branch of a landing is its proof; the
  agent guide's topic checks come from manual runs.
* MOD-I562: a newer push cancels the older push run of a topic or staging branch in every
  uPortal-start workflow (reverses MOD-I500 for staging); a running integration run is never
  cancelled, and a push never cancels a manual or scheduled run (one concurrency group per event).
  Follows MOD-D64.
* MOD-I563: a manual `Integration` run on a topic branch runs the workstream set, or with the input
  `full` ticked the set of the integration branch.
