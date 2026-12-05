#!/usr/bin/env bash
# Checks that every job of every workflow that sets up Gradle installs the Maven Central mirror
# (.github/scripts/central-mirror.sh) in the step right after setup-gradle, so that no Gradle build
# of the job resolves from Maven Central first. central-mirror.test.sh tests the script itself.
#
#   .github/scripts/central-mirror-steps.test.sh
set -uo pipefail

WORKFLOWS=$(cd "$(dirname "$0")/../workflows" && pwd)
failures=0
cases=0
for workflow in "$WORKFLOWS"/*.yml; do
    cases=$((cases + 1))
    # the line of each setup-gradle step whose next step isn't the mirror
    missing=$(awk '
        /uses: gradle\/actions\/setup-gradle@/ { open = NR; next }
        open && /^ *- name: Use the Maven Central mirror$/ { mirror = NR; next }
        mirror && /run: (plan\/)?\.github\/scripts\/central-mirror\.sh$/ { open = 0; mirror = 0; next }
        open && /^ *- name:/ { print open; open = 0; mirror = 0 }
        END { if (open) print open }' "$workflow")
    if [ -z "$missing" ]; then
        printf 'ok    %-58s every setup-gradle\n' "mirror step in $(basename "$workflow")"
    else
        printf 'FAIL  %-58s none after the setup-gradle of line %s\n' "mirror step in $(basename "$workflow")" \
            "$(tr '\n' ' ' <<< "$missing")"
        failures=$((failures + 1))
    fi
done
echo "$cases rows, $failures failed"
[ "$failures" -eq 0 ]
