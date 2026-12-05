# Google's Maven Central mirror in CI (`ci/central-mirror`)

## Report

Branch `ci/central-mirror` in uPortal-start, from `staging/landing-17` at `346838054`. The owner
agreed on 2026-12-05 (board answer `ci-central-mirror`, 18:25 UTC) that CI may use Google's mirror
of Maven Central, prototype only. Status: ready for review. The init script and its installer are
the uPortal half's (uPortal `ci/central-mirror` at `b0b520cf9`, init script sha256
`b18f2cad947b…`), taken byte for byte; this branch
puts the installer after every setup-gradle step and checks that none is missing.

## Why

Maven Central answers 429 to the account's CI jobs and fails them before any test. On 2026-12-05
the uPortal build of job 145715879601 and the DB harness job 145702668125 failed on a 429, and the
G-index job 145745302240 failed in its deploy when Central reported 15 artifacts that exist (asm
9.11, pluto-util 2.1.0-M3, jspecify 1.0.1 and others) as not found. A local `./gradlew` in a
cloud session got the same 429.

## What changes

* `.github/gradle/central-mirror.init.gradle`, written by the uPortal half and used as it is:
  `https://maven-central.storage-download.googleapis.com/maven2` in front of every
  `repo.maven.apache.org` repository, and in front of the Gradle Plugin Portal (which redirects to
  Central) for everything but plugin markers, which keep coming from the portal. There is no
  fallback to Maven Central: Gradle asks the next repository for every version list and every
  module the earlier ones lack, so a fallback would meet the same 429. A file the mirror lacks, a
  500 or a hang at the mirror fails the resolution; `CENTRAL_MIRROR=off` is the switch for that.
* `.github/scripts/central-mirror.sh` (also the uPortal half's, with its 9-row table test) copies
  it into `init.d` of the job's Gradle user home, which Gradle reads for every build that uses
  that home. It turns a Windows path such as `D:\a\.gradle` into one Git Bash can write.
* `.github/scripts/central-mirror-steps.test.sh` fails when a setup-gradle step of any workflow
  isn't followed by the mirror step. Workflow lint runs both tests.
* A step "Use the Maven Central mirror" right after each of the 23 setup-gradle steps of `CI`,
  `DB upgrade harness`, `Integration`, `G-index`, `Migration equivalence` and `HTTP replay`. The
  repository variable `CENTRAL_MIRROR=off` skips it.

The build files don't change.

## Where each Gradle run keeps its home

| Gradle run | Jobs | Gradle | Gradle user home |
| --- | --- | --- | --- |
| uPortal-start's own build | every job with setup-gradle except Build uPortal | 9.8.1 (wrapper) | `~/.gradle`; setup-gradle may set `GRADLE_USER_HOME` on Windows (`D:\a\.gradle`) |
| uPortal from its checkout | Build uPortal of Integration, G-index, Migration equivalence, HTTP replay | uPortal's wrapper | `~/.gradle`; the repository's scripts are under `plan/`, whose sparse checkout now has `.github/gradle` |
| uPortal 5.17.9 in Migration equivalence | In place, Copy | uPortal-start's 9.8.1, with `-PuPortalVersion=5.17.9` | `~/.gradle` |
| uPortal-start master with 5.17 | HTTP replay, Record the 5.17 reference | 6.9.4 (the reference checkout's wrapper) | `~/.gradle` |

No script under `tests/` or `.github/scripts` sets `GRADLE_USER_HOME` or passes `-g`. The step
runs after setup-gradle because setup-gradle can move the home and restores its cache into it.

## Proof

Local, in this session, where Maven Central answered 429 to a plain `./gradlew` earlier the same
day: an empty Gradle user home, `central-mirror.sh` run into it, then
`./gradlew --no-daemon --refresh-dependencies --info -PdbVendor=mysql-9.7 assemble` on
uPortal-start at this branch (Gradle 9.8.1, uPortal 5.17.9).

With the mirror-only script (`b0b520cf9`): BUILD SUCCESSFUL in 1m 57s. Hosts in the log:

| Host | Requests |
| --- | --- |
| `maven-central.storage-download.googleapis.com` | 494 |
| `plugins.gradle.org` | 8 (the docker and node plugins and their markers, hosted there) |
| `repo.maven.apache.org` | no request; 2 checksum matches, below |
| `nodejs.org`, `jitpack.io`, `services.gradle.org` | 1 each |

Nothing uPortal-start needs is missing on the mirror. With the first version (`9f23bae17`, Central
as the fallback) the same run made 495 requests to the mirror and one GET to Central, a 404 for
`org/nodejs/node/24.11.1/node-24.11.1.pom`; without the fallback that lookup ends at jitpack's
404, and Node.js comes from nodejs.org as before.

What can still reach Maven Central:

* `gradle/tasks/perf.gradle` (jasypt from `mavenCentral()`) and `gradle/tasks/docker.gradle`
  (the docker plugin from `gradlePluginPortal()`) declare their own `buildscript` repositories,
  which an init script can't reach. In this run jasypt's POM and jar came from the mirror through
  another classpath, and `perf.gradle`'s Central repository only matched them by checksum ("Found
  locally available resource with matching checksum"), which is a small request for the checksum
  file; the docker plugin is published on the portal. If Central refuses those, the build fails
  as before. Moving the two dependencies into the root `buildscript` would close that, at the cost
  of a build file change, which this topic leaves out.
* The 5.17 build on Gradle 6.9.4 (HTTP replay's record job, manual only): the uPortal half measured
  7 requests to Central with the first version, one of which got a 429.

The Gradle seed, with the first version: the module cache and wrapper of that home, packed as the
seed is (zip, no compression, without lock files: 1.3 GB) and unpacked into a new home with the
mirror installed, ran the same `assemble` with `--offline`: BUILD SUCCESSFUL in 59 s. Gradle keeps
the files by module and checksum, not by repository, so a seed made with the mirror serves later
jobs; the second version changes where files come from, not how they are kept.

CI: the first push of this branch is its proof in Actions; see the runs of the head below.

## Proposed log row

* MOD-I485: CI resolves Maven Central artifacts through Google's mirror only
  (`.github/gradle/central-mirror.init.gradle`, installed into each job's Gradle user home by
  `central-mirror.sh` after setup-gradle), with no fallback to Central; the repository variable
  `CENTRAL_MIRROR=off` turns it off. `perf.gradle` and `docker.gradle` keep their own buildscript
  repositories. Prototype only.
