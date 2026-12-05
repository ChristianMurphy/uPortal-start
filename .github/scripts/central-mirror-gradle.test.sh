#!/usr/bin/env bash
# Runs Gradle offline with .github/gradle/central-mirror.init.gradle and a "mirror" that is a file
# repository holding one module, test:lib:1.0. Maven Central and the Gradle Plugin Portal can't be
# reached offline, so a build that resolves the module got it from the mirror. Each row declares the
# repository one way uPortal-start does, among them the buildscript block of a script plugin applied
# with `apply from:` (gradle/tasks/perf.gradle and docker.gradle). central-mirror.test.sh tests the
# installer.
#
#   .github/scripts/central-mirror-gradle.test.sh
#
# Gradle 9 runs from the repository's wrapper on Java 17 or later (JAVA_HOME_21_X64 on a GitHub
# runner, else JAVA_HOME). The Gradle 6.9.4 row runs when GRADLE_6_HOME names an unpacked
# gradle-6.9.4 distribution and JAVA_HOME_11_X64 (or JAVA_11_HOME) a Java 11; otherwise it is
# skipped and says why. The rows take a minute or two.
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
INIT="$ROOT/.github/gradle/central-mirror.init.gradle"
WORK=$(mktemp -d)
# The daemon row's daemon goes too when the script stops early
cleanup() {
    if [ -d "$WORK/home-daemon" ]; then
        JAVA_HOME="$JAVA" "$ROOT/gradlew" --stop -g "$WORK/home-daemon" > /dev/null 2>&1
    fi
    rm -rf "$WORK"
}
trap cleanup EXIT
failures=0
cases=0
JAVA=${JAVA_HOME_21_X64:-${JAVA_HOME:-}}
JAVA11=${JAVA_HOME_11_X64:-${JAVA_11_HOME:-}}

# The mirror holds test:lib:1.0 with one class in it
mkdir -p "$WORK/mirror/test/lib/1.0" "$WORK/classes/testlib"
cat > "$WORK/mirror/test/lib/1.0/lib-1.0.pom" <<'POM'
<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion>
<groupId>test</groupId><artifactId>lib</artifactId><version>1.0</version></project>
POM
printf 'package testlib; public class Lib { public static String hello() { return "from the mirror"; } }\n' > "$WORK/classes/testlib/Lib.java"
if ! "$JAVA/bin/javac" --release 8 -Xlint:-options -d "$WORK/classes" "$WORK/classes/testlib/Lib.java" ||
    ! (cd "$WORK/classes" && "$JAVA/bin/jar" cf "$WORK/mirror/test/lib/1.0/lib-1.0.jar" testlib/Lib.class); then
    echo "Could not build the test module with the Java in '$JAVA'"
    exit 2
fi

TASK="tasks.register('hello') { doLast { println testlib.Lib.hello() } }"
buildscript_block() {  # buildscript_block <repository declaration>
    printf 'buildscript {\n    repositories { %s }\n    dependencies { classpath "test:lib:1.0" }\n}\n' "$1"
}

# row <name> <expected: pass|fail> <mirror: on|off> <build.gradle> [<applied.gradle>] [<gradle>]
#     [<java>] [<line the output must have>]
row() {
    local name="$1" expected="$2" mirror="$3" build="$4" applied="${5:-}" gradle="${6:-$ROOT/gradlew}"
    local java="${7:-$JAVA}" line="${8:-}" dir got init=()
    cases=$((cases + 1))
    dir="$WORK/case$cases"
    mkdir -p "$dir"
    echo "rootProject.name = 'case$cases'" > "$dir/settings.gradle"
    printf '%s\n' "$build" > "$dir/build.gradle"
    if [ -n "$applied" ]; then printf '%s\n' "$applied" > "$dir/applied.gradle"; fi
    if [ "$mirror" = on ]; then init=(--init-script "$INIT"); fi
    # Each row has its own Gradle home, so nothing it resolves carries over to the next one, and
    # all of them share the wrapper's download of Gradle
    mkdir -p "$WORK/home-$cases" "$WORK/wrapper"
    ln -s "$WORK/wrapper" "$WORK/home-$cases/wrapper"
    if (cd "$dir" && JAVA_HOME="$java" "$gradle" --no-daemon --offline -p "$dir" -g "$WORK/home-$cases" \
            "${init[@]}" -DcentralMirror.mirror="file://$WORK/mirror" hello > "$dir/out" 2>&1) &&
            grep -q "from the mirror" "$dir/out"; then
        got=pass
    else
        got=fail
    fi
    if [ -n "$line" ] && ! grep -qF -- "$line" "$dir/out"; then got="$got, without \"$line\""; fi
    if [ "$got" = "$expected" ]; then
        printf 'ok    %-58s %s\n' "$name" "$got"
    else
        printf 'FAIL  %-58s expected %s, got %s\n' "$name" "$expected" "$got"
        grep -v '^Picked up' "$dir/out" | sed -n '1,25s/^/        /p'
        failures=$((failures + 1))
    fi
}

row "root buildscript, mavenCentral()" pass on "$(buildscript_block 'mavenCentral()')
$TASK"
row "script plugin, mavenCentral() (perf.gradle)" pass on "apply from: 'applied.gradle'" \
    "$(buildscript_block 'mavenCentral()')
$TASK"
row "script plugin, gradlePluginPortal() (docker.gradle)" pass on "apply from: 'applied.gradle'" \
    "$(buildscript_block 'gradlePluginPortal()')
$TASK"
row "mirror off: the script plugin asks Maven Central" fail off "apply from: 'applied.gradle'" \
    "$(buildscript_block 'mavenCentral()')
$TASK"

# Two builds in one daemon: each has exactly one mirror in front of the portal. The hook outlives
# a build in the daemon, so the second build must replace it, not run it beside its own. The daemon
# has its own Gradle home and is stopped by its process id afterwards.
cases=$((cases + 1))
dir="$WORK/daemon"
mkdir -p "$dir" "$WORK/home-daemon"
ln -s "$WORK/wrapper" "$WORK/home-daemon/wrapper"
echo "rootProject.name = 'daemon'" > "$dir/settings.gradle"
printf '%s\n' "println \"daemon \${ProcessHandle.current().pid()}\"" \
    "println \"plugin repositories: \${gradle.settings.pluginManagement.repositories*.name}\"" \
    "apply from: 'applied.gradle'" > "$dir/build.gradle"
printf '%s\n' "$(buildscript_block 'gradlePluginPortal()')" "$TASK" > "$dir/applied.gradle"
expected="plugin repositories: [mavenCentralMirrorBeforePluginPortal, Gradle Central Plugin Repository]"
got=ok
for build in 1 2; do
    (cd "$dir" && JAVA_HOME="$JAVA" "$ROOT/gradlew" --daemon --offline -p "$dir" -g "$WORK/home-daemon" \
        --init-script "$INIT" -DcentralMirror.mirror="file://$WORK/mirror" hello > "$dir/out$build" 2>&1)
    if ! grep -qxF "$expected" "$dir/out$build" || ! grep -q "from the mirror" "$dir/out$build"; then
        got="build $build: $(grep -E '^plugin repositories|FAIL' "$dir/out$build" | head -2 | tr '\n' ' ')"
    fi
done
pids=$(sed -n 's/^daemon //p' "$dir/out1" "$dir/out2" | sort -u)
if [ "$(wc -w <<< "$pids")" != 1 ]; then got="$got; the builds ran in daemons $(tr '\n' ' ' <<< "$pids")"; fi
for pid in $pids; do kill "$pid" 2> /dev/null; done
if [ "$got" = ok ]; then
    printf 'ok    %-58s one mirror in each build\n' "two builds in one daemon"
else
    printf 'FAIL  %-58s %s\n' "two builds in one daemon" "$got"
    failures=$((failures + 1))
fi

if [ -n "${GRADLE_6_HOME:-}" ] && [ -x "$GRADLE_6_HOME/bin/gradle" ] && [ -n "$JAVA11" ]; then
    row "Gradle 6.9.4: script plugin unchanged, with a warning" fail on "apply from: 'applied.gradle'" \
        "$(buildscript_block 'mavenCentral()')
$TASK" "$GRADLE_6_HOME/bin/gradle" "$JAVA11" "script plugins with their own buildscript block resolve from Maven Central on Gradle 6.9.4"
    row "Gradle 6.9.4: root buildscript from the mirror" pass on "$(buildscript_block 'mavenCentral()')
$TASK" "" "$GRADLE_6_HOME/bin/gradle" "$JAVA11"
else
    printf 'skip  %-58s %s\n' "Gradle 6.9.4 rows" "GRADLE_6_HOME or a Java 11 is not set (no download offline)"
fi

echo "$cases rows, $failures failed"
[ "$failures" -eq 0 ]
