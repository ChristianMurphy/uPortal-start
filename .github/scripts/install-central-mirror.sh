#!/usr/bin/env bash
# Puts the Maven Central mirror init script into the Gradle user home of this job (prototype only,
# board answer ci-central-mirror, 2026-12-05). Maven Central answered 429 to our CI jobs and failed
# them before any test. .github/gradle/central-mirror.init.gradle puts Google's mirror of Maven
# Central in front of every repo.maven.apache.org repository and keeps Maven Central behind it.
#
# Gradle reads every *.gradle file in <Gradle user home>/init.d for every build that uses that home:
# uPortal-start's own build, the build of uPortal from its checkout, and the 5.17 builds on Gradle
# 6.9.4. No job sets GRADLE_USER_HOME itself; setup-gradle may move it (to D:\a\.gradle on a Windows
# runner), so a job runs this after setup-gradle. The repository variable CENTRAL_MIRROR=off skips
# the step in the workflows.
#
#   install-central-mirror.sh
#
# Environment: GRADLE_USER_HOME (default ~/.gradle), INIT_SCRIPT (default the script next to this
# one's directory, .github/gradle/central-mirror.init.gradle).
# Exit status: 0 when the script is in place, 1 when it can't be read or copied.
# The table test is .github/scripts/install-central-mirror.test.sh.
set -uo pipefail

source=${INIT_SCRIPT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/gradle/central-mirror.init.gradle}
home=${GRADLE_USER_HOME:-$HOME/.gradle}
target="$home/init.d/central-mirror.gradle"

if [ ! -r "$source" ]; then
    echo "::error title=Central mirror::cannot read $source"
    exit 1
fi
if ! mkdir -p "$home/init.d" || ! cp "$source" "$target"; then
    echo "::error title=Central mirror::cannot write $target"
    exit 1
fi
echo "Central mirror: $source is $target ($(sha256sum "$target" | cut -c1-12))"
