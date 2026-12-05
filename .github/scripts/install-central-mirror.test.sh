#!/usr/bin/env bash
# Table test of install-central-mirror.sh. Each row runs the script with a Gradle user home and an
# init script and compares its exit status and the file it leaves in init.d with the expected ones.
#
#   .github/scripts/install-central-mirror.test.sh
set -uo pipefail

SCRIPT=$(cd "$(dirname "$0")" && pwd)/install-central-mirror.sh
WORK=$(mktemp -d)
trap 'chmod -R u+w "$WORK" 2> /dev/null; rm -rf "$WORK"' EXIT
failures=0
cases=0
echo "// the mirror" > "$WORK/mirror.gradle"

# row <name> <expected status> <expected file in init.d, or "none"> <environment assignments...>
row() {
    local name="$1" status="$2" file="$3" got got_file
    shift 3
    cases=$((cases + 1))
    env -i PATH="$PATH" HOME="$WORK/home$cases" "$@" "$SCRIPT" > "$WORK/out$cases" 2>&1
    got=$?
    got_file=none
    for candidate in "$WORK/home$cases/.gradle/init.d/central-mirror.gradle" "$WORK/gh$cases/init.d/central-mirror.gradle"; do
        if [ -f "$candidate" ] && cmp -s "$candidate" "$WORK/mirror.gradle"; then got_file=${candidate#"$WORK"/}; fi
    done
    if [ "$got" = "$status" ] && { [ "$file" = none ] && [ "$got_file" = none ] || [ "$got_file" = "${file//N/$cases}" ]; }; then
        printf 'ok    %-58s status %s, %s\n' "$name" "$got" "$got_file"
    else
        printf 'FAIL  %-58s expected status %s, %s; got %s, %s\n' "$name" "$status" "${file//N/$cases}" "$got" "$got_file"
        sed 's/^/        /' "$WORK/out$cases"
        failures=$((failures + 1))
    fi
}

row "the default Gradle user home"               0 "homeN/.gradle/init.d/central-mirror.gradle" INIT_SCRIPT="$WORK/mirror.gradle"
row "GRADLE_USER_HOME set, as setup-gradle may"  0 "ghN/init.d/central-mirror.gradle" INIT_SCRIPT="$WORK/mirror.gradle" GRADLE_USER_HOME="$WORK/gh2"
mkdir -p "$WORK/gh3/init.d"
echo "// an older copy" > "$WORK/gh3/init.d/central-mirror.gradle"
row "an older copy is replaced"                  0 "ghN/init.d/central-mirror.gradle" INIT_SCRIPT="$WORK/mirror.gradle" GRADLE_USER_HOME="$WORK/gh3"
row "the init script is missing"                 1 none INIT_SCRIPT="$WORK/missing.gradle"
mkdir -p "$WORK/gh5"
chmod a-w "$WORK/gh5"
if [ -w "$WORK/gh5" ]; then
    # root writes anyway: make init.d a file instead, so the copy can't go there
    chmod u+w "$WORK/gh5"
    touch "$WORK/gh5/init.d"
fi
row "the Gradle user home can't be written"      1 none INIT_SCRIPT="$WORK/mirror.gradle" GRADLE_USER_HOME="$WORK/gh5"
# the default init script is the repository's own, next to the scripts
cases=$((cases + 1))
if [ -f "$(dirname "$SCRIPT")/../gradle/central-mirror.init.gradle" ]; then
    if env -i PATH="$PATH" HOME="$WORK/home$cases" "$SCRIPT" > /dev/null 2>&1 &&
        cmp -s "$WORK/home$cases/.gradle/init.d/central-mirror.gradle" "$(dirname "$SCRIPT")/../gradle/central-mirror.init.gradle"; then
        printf 'ok    %-58s installed\n' "the repository's init script by default"
    else
        printf 'FAIL  %-58s not installed\n' "the repository's init script by default"
        failures=$((failures + 1))
    fi
else
    printf 'FAIL  %-58s .github/gradle/central-mirror.init.gradle is missing\n' "the repository's init script by default"
    failures=$((failures + 1))
fi

# Every job of every workflow that sets up Gradle installs the mirror right after it
for workflow in "$(dirname "$SCRIPT")"/../workflows/*.yml; do
    cases=$((cases + 1))
    missing=$(awk '
        /uses: gradle\/actions\/setup-gradle@/ { open = NR; next }
        open && /- name: Use the Maven Central mirror/ { open = 0; next }
        open && /^ *- name:/ && !/- name: Use the Maven Central mirror/ { print open; open = 0 }
        END { if (open) print open }' "$workflow")
    if [ -z "$missing" ]; then
        printf 'ok    %-58s every setup-gradle\n' "mirror step in $(basename "$workflow")"
    else
        printf 'FAIL  %-58s no mirror step after the setup-gradle of line %s\n' "mirror step in $(basename "$workflow")" "$(tr '\n' ' ' <<< "$missing")"
        failures=$((failures + 1))
    fi
done

echo "$cases rows, $failures failed"
[ "$failures" -eq 0 ]
