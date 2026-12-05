# Google's Maven Central mirror in CI (`ci/central-mirror`)

## Report

Branch `ci/central-mirror` in uPortal-start, from `staging/landing-17` at `346838054`. The owner
agreed on 2026-12-05 (board answer `ci-central-mirror`, 18:25 UTC) that CI may use Google's mirror
of Maven Central, prototype only. Status: waiting for the init script from the uPortal half.

## Why

Maven Central answers 429 to the account's CI jobs and fails them before any test. On 2026-12-05
the uPortal build of job 145715879601 and the DB harness job 145702668125 failed on a 429, and the
G-index job 145745302240 failed in its deploy when Central reported 15 artifacts that exist (asm
9.11, pluto-util 2.1.0-M3, jspecify 1.0.1 and others) as not found. A local `./gradlew` in a
cloud session got the same 429.

## What changes

* `.github/gradle/central-mirror.init.gradle`, written by the uPortal half and used as it is:
  `https://maven-central.storage-download.googleapis.com/maven2` in front of every
  `repo.maven.apache.org` repository, with Maven Central kept behind it.
* `.github/scripts/install-central-mirror.sh` copies it into `init.d` of the job's Gradle user
  home, which Gradle reads for every build that uses that home.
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

Pending: the local run with the init script in init.d.

## Proposed log row

* MOD-I?: CI resolves Maven Central artifacts through Google's mirror first
  (`.github/gradle/central-mirror.init.gradle`, installed into each job's Gradle user home by
  `install-central-mirror.sh` after setup-gradle), with Maven Central kept as the fallback; the
  repository variable `CENTRAL_MIRROR=off` turns it off. Prototype only.
