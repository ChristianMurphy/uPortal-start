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
  (the docker plugin from `gradlePluginPortal()`) are script plugins with their own `buildscript`
  block, which no public Gradle hook reaches. Replay run 47565494507 on staging/landing-18 failed
  there: Maven Central answered 429 for jasypt. Branch `ci/central-mirror-script-plugins` adds a
  hook to the init script for Gradle 9 (see below); without it, those two still resolve from Maven
  Central and the portal.
* The 5.17 build on Gradle 6.9.4 (HTTP replay's record job, manual only): the uPortal half measured
  7 requests to Central with the first version, one of which got a 429.

The Gradle seed, with the first version: the module cache and wrapper of that home, packed as the
seed is (zip, no compression, without lock files: 1.3 GB) and unpacked into a new home with the
mirror installed, ran the same `assemble` with `--offline`: BUILD SUCCESSFUL in 59 s. Gradle keeps
the files by module and checksum, not by repository, so a seed made with the mirror serves later
jobs; the second version changes where files come from, not how they are kept.

CI: the first push of this branch is its proof in Actions; see the runs of the head below.

## Script plugins (`ci/central-mirror-script-plugins`)

On Gradle 9 the init script replaces `mavenCentral()` and `gradlePluginPortal()` on the class of
Gradle's repository handlers, taken from a live project's buildscript handler, with a Groovy
metaClass method that calls the original and then gives the handler the same mirror treatment as
every other one. A script plugin's handler is of the same class, so its `mavenCentral()` resolves
from the mirror and its `gradlePluginPortal()` gets the mirror in front, plugin markers excluded.
It relies on how Gradle 9 dispatches calls from build scripts. Gradle 6.9.4 dispatches past the
metaClass (tested: the same class, the method not called), so on Gradle below 9 the init script
logs one warning and changes nothing for script plugins; the root buildscript and the projects
still use the mirror there. If the hook can't be installed, the build logs a warning and goes on as
before.

The metaClass change lives as long as the Gradle JVM. The review found that in a reused daemon
the second build put three copies of the mirror in front of the portal, since the first build's
hook still ran. The hook is now made again in `beforeSettings`, before any repository is declared,
and the move of the portal skips a handler that already has the mirror in front of it: three
builds in one daemon each had one mirror in front of the portal. A build without the init script
in a daemon that ran one with it still sends those two calls through the mirror; CI installs the
file for every build of a job, and agents run with `--no-daemon`.

What the hook covers: the Groovy calls `mavenCentral()` and `gradlePluginPortal()` without
arguments, which is how both of uPortal-start's script plugins declare them. Not covered: those
calls with a configuration block, `maven { url ... }` with Central's URL, and Kotlin script
plugins.

`.github/scripts/central-mirror-gradle.test.sh` runs Gradle offline with a file repository as the
mirror: root buildscript with `mavenCentral()`, a script plugin with `mavenCentral()`, a script
plugin with `gradlePluginPortal()`, and the mirror off (fails, as Central can't be reached), all on
Gradle 9.8.1; with `GRADLE_6_HOME` set, also Gradle 6.9.4 (script plugin unchanged with the
warning, root buildscript from the mirror). Before the hook, the script plugin rows failed with
"Could not find test:lib:1.0 ... Required by: script 'applied.gradle'". Workflow lint runs it (about 35 s;
the rows share one download of Gradle); the 6.9.4 rows are skipped there, since the runner has no
Gradle 6.9.4 offline.

uPortal-start's own build from an empty Gradle home with the hook,
`./gradlew --no-daemon --refresh-dependencies --info -PdbVendor=mysql-9.7 assemble`: BUILD
SUCCESSFUL, 495 requests to the mirror, 8 to the portal, none to `repo.maven.apache.org` (the
jasypt checksum check of `perf.gradle` went to the mirror too).

uPortal has no script plugin with its own buildscript block (all `.gradle` files on
`feat/uportal-6` checked), so it doesn't depend on the hook; the init script stays the same file
in both repositories: uPortal branch `ci/central-mirror-script-plugins` at `7da8dc27e6`
(`d753b8a277` has this file, sha256 `d3a67ecf9519…`). The uPortal half's fresh-home run over every
resolvable configuration of uPortal made 1551 requests to the mirror and none to Maven Central.

## Proposed log row

* MOD-I485: CI resolves Maven Central artifacts through Google's mirror only
  (`.github/gradle/central-mirror.init.gradle`, installed into each job's Gradle user home by
  `central-mirror.sh` after setup-gradle), with no fallback to Central; the repository variable
  `CENTRAL_MIRROR=off` turns it off. `perf.gradle` and `docker.gradle` keep their own buildscript
  repositories. Prototype only.
