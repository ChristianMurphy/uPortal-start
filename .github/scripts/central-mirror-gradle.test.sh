#!/usr/bin/env bash
# Runs Gradle with .github/gradle/central-mirror.init.gradle against two file repositories: an empty
# "Maven Central" and a "mirror" that holds the one module the build needs. A row passes when the
# build resolves the module, so from the mirror. It checks the kinds of repository declaration that
# uPortal-start uses, among them the buildscript block of a script plugin applied with `apply from:`
# (gradle/tasks/perf.gradle and docker.gradle). central-mirror.test.sh tests the installer.
#
#   .github/scripts/central-mirror-gradle.test.sh
#
# It needs Java 17 or later for Gradle (JAVA_HOME_21_X64 on a GitHub runner, else JAVA_HOME) and
# runs the repository's Gradle wrapper, so it takes a minute or two.
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
INIT="$ROOT/.github/gradle/central-mirror.init.gradle"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
failures=0
cases=0
JAVA=${JAVA_HOME_21_X64:-${JAVA_HOME:-}}

# The mirror holds test:lib:1.0 with a class in it; Central is empty
mkdir -p "$WORK/central" "$WORK/mirror/test/lib/1.0" "$WORK/classes/testlib"
cat > "$WORK/mirror/test/lib/1.0/lib-1.0.pom" <<'POM'
<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion>
<groupId>test</groupId><artifactId>lib</artifactId><version>1.0</version></project>
POM
printf 'package testlib; public class Lib { public static String hello() { return "from the mirror"; } }\n' > "$WORK/classes/testlib/Lib.java"
"$JAVA/bin/javac" -d "$WORK/classes" "$WORK/classes/testlib/Lib.java" &&
    (cd "$WORK/classes" && "$JAVA/bin/jar" cf "$WORK/mirror/test/lib/1.0/lib-1.0.jar" testlib/Lib.class) || {
    echo "Could not build the test module with $JAVA"; exit 2; }
CENTRAL_URL="file://$WORK/central"
CENTRAL_DECL="maven { url = '$CENTRAL_URL' }"

# row <name> <expected: pass|fail> <build.gradle> [<file applied with apply from>]
row() {
    local name="$1" expected="$2" build="$3" applied="${4:-}" dir got
    cases=$((cases + 1))
    dir="$WORK/case$cases"
    mkdir -p "$dir"
    echo "rootProject.name = 'case$cases'" > "$dir/settings.gradle"
    printf '%s\n' "$build" > "$dir/build.gradle"
    if [ -n "$applied" ]; then printf '%s\n' "$applied" > "$dir/applied.gradle"; fi
    if (cd "$dir" && JAVA_HOME="$JAVA" "$ROOT/gradlew" -q --no-daemon --offline -p "$dir" \
            -g "$WORK/gradle-home" --init-script "$INIT" \
            -DcentralMirror.central="$CENTRAL_URL" -DcentralMirror.mirror="file://$WORK/mirror" \
            hello > "$dir/out" 2>&1) && grep -q "from the mirror" "$dir/out"; then
        got=pass
    else
        got=fail
    fi
    if [ "$got" = "$expected" ]; then
        printf 'ok    %-58s %s\n' "$name" "$got"
    else
        printf 'FAIL  %-58s expected %s, got %s\n' "$name" "$expected" "$got"
        sed -n '1,25s/^/        /p' "$dir/out"
        failures=$((failures + 1))
    fi
}

TASK="tasks.register('hello') { doLast { println testlib.Lib.hello() } }"

row "the root buildscript" pass "buildscript {
    repositories { $CENTRAL_DECL }
    dependencies { classpath 'test:lib:1.0' }
}
$TASK"

row "a script plugin's own buildscript (perf.gradle)" pass "apply from: 'applied.gradle'" "buildscript {
    repositories { $CENTRAL_DECL }
    dependencies { classpath 'test:lib:1.0' }
}
$TASK"

# A control: without the init script's mirror, Central alone has nothing, so the build must fail
cases=$((cases + 1))
dir="$WORK/control"
mkdir -p "$dir"
echo "rootProject.name = 'control'" > "$dir/settings.gradle"
printf '%s\n' "buildscript {
    repositories { $CENTRAL_DECL }
    dependencies { classpath 'test:lib:1.0' }
}
$TASK" > "$dir/build.gradle"
if (cd "$dir" && JAVA_HOME="$JAVA" "$ROOT/gradlew" -q --no-daemon --offline -p "$dir" -g "$WORK/gradle-home" hello > "$dir/out" 2>&1); then
    printf 'FAIL  %-58s passed without the mirror\n' "control: Central alone"
    failures=$((failures + 1))
else
    printf 'ok    %-58s fail\n' "control: Central alone"
fi

echo "$cases rows, $failures failed"
[ "$failures" -eq 0 ]
