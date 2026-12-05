#!/usr/bin/env bash
# Table test of find-gradle-seed.sh. Each row gives a branch, whether the Gradle home already has a
# module cache, the artifacts that a fake gh lists and the event of each run. It runs the script and
# compares the run it chose ("none" for no download) and whether it marked the job as one that
# must not save the cache.
#
#   .github/scripts/find-gradle-seed.test.sh
set -uo pipefail

SCRIPT=$(cd "$(dirname "$0")" && pwd)/find-gradle-seed.sh
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
failures=0
cases=0

# A fake gh: "gh api <path> --jq <filter>" answers from the files in $FAKE. The artifacts file
# holds the lines that the real filter would print (id, run id, head repository id, branch), newest
# first; runs/<id> holds a run's event and conclusion. A file named "fail-<name>" makes that call fail.
mkdir -p "$WORK/bin"
cat > "$WORK/bin/gh" <<'GH'
#!/usr/bin/env bash
path="$2"
echo "$path" >> "$FAKE/asked"
case "$path" in
    repos/owner/uPortal-start)
        [ -e "$FAKE/fail-repository" ] && { echo "HTTP 500" >&2; exit 1; }
        echo 42 ;;
    "repos/owner/uPortal-start/actions/artifacts?name=gradle-home-seed&per_page=30")
        [ -e "$FAKE/fail-artifacts" ] && { echo "HTTP 403" >&2; exit 1; }
        cat "$FAKE/artifacts" ;;
    repos/owner/uPortal-start/actions/runs/*)
        run=${path##*/}
        [ -e "$FAKE/fail-run-$run" ] && { echo "HTTP 404" >&2; exit 1; }
        cat "$FAKE/runs/$run" ;;
    *) echo "unexpected gh call: $*" >&2; exit 2 ;;
esac
GH
chmod +x "$WORK/bin/gh"

# row <name> <expected run|none> <expected seeded: true|false> <branch> <home: empty|cached>
#     <artifact lines, ";" between them> <run events, "id=event" with "," between them>
#     [files that make calls fail, "," between them]
row() {
    local name="$1" expected="$2" seeded="$3" branch="$4" home="$5" artifacts="$6" events="$7" failing="${8:-}"
    local fake="$WORK/case$cases" out status answer got_seeded pair
    cases=$((cases + 1))
    mkdir -p "$fake/runs" "$fake/home"
    if [ "$home" = cached ]; then mkdir -p "$fake/home/caches/modules-2/files-2.1"; fi
    tr ';' '\n' <<< "$artifacts" > "$fake/artifacts"
    IFS=, read -ra pairs <<< "$events"
    for pair in "${pairs[@]}"; do [ -n "$pair" ] && echo "${pair#*=}" > "$fake/runs/${pair%%=*}"; done
    for pair in ${failing//,/ }; do touch "$fake/$pair"; done
    : > "$fake/output"
    : > "$fake/env"
    out=$(env PATH="$WORK/bin:$PATH" FAKE="$fake" REPOSITORY=owner/uPortal-start BRANCH="$branch" \
        GRADLE_HOME="$fake/home" GITHUB_OUTPUT="$fake/output" GITHUB_ENV="$fake/env" "$SCRIPT" 2>&1)
    status=$?
    answer=$(sed -n 's/^run-id=//p' "$fake/output")
    [ -n "$answer" ] || answer=none
    got_seeded=false
    if grep -qx 'GRADLE_CACHE_SEEDED=true' "$fake/env"; then got_seeded=true; fi
    # a branch that keeps its own cache, or a home that has one, doesn't ask GitHub
    if [ "$seeded$home" != trueempty ] && [ -e "$fake/asked" ]; then status="asked GitHub: $(tr '\n' ' ' < "$fake/asked")"; fi
    if [ "$status" = 0 ] && [ "$answer" = "$expected" ] && [ "$got_seeded" = "$seeded" ]; then
        printf 'ok    %-58s %s, seeded=%s\n' "$name" "$answer" "$got_seeded"
    else
        printf 'FAIL  %-58s expected %s, seeded=%s; got %s, seeded=%s (status %s)\n%s\n' \
            "$name" "$expected" "$seeded" "$answer" "$got_seeded" "$status" "$out"
        failures=$((failures + 1))
    fi
}

INTEGRATION=feat/uportal-6
OLD=ccr-43ba0785-hzlrj5
row "topic branch, a seed from the integration branch"     101  true  fix/topic empty "11 101 42 $INTEGRATION" "101=push success"
row "staging branch, a seed from the integration branch"   101  true  staging/landing-7 empty "11 101 42 $INTEGRATION" "101=push success"
row "old topic name, a seed from the old integration name" 101  true  "$OLD-topic" empty "11 101 42 $OLD" "101=push success"
row "topic branch, no seed yet"                            none true  fix/topic empty "" ""
row "topic branch whose cache was restored"                none true  fix/topic cached "11 101 42 $INTEGRATION" "101=push success"
row "integration branch: its own cache"                    none false "$INTEGRATION" empty "11 101 42 $INTEGRATION" "101=push success"
row "old integration name: its own cache"                  none false "$OLD" empty "11 101 42 $OLD" "101=push success"
row "master: the action's default"                         none false master empty "11 101 42 $INTEGRATION" "101=push success"
row "a seed from a topic branch is not used"               none true  fix/topic empty "11 101 42 fix/other" "101=push success"
row "a seed from a staging branch is not used"             none true  fix/topic empty "11 101 42 staging/landing-7" "101=push success"
row "a seed from a fork is not used"                       none true  fix/topic empty "11 101 77 $INTEGRATION" "101=push success"
row "a seed from a manual run is not used"                 none true  fix/topic empty "11 101 42 $INTEGRATION" "101=workflow_dispatch success"
row "a seed from a failed integration run is not used"     none true  fix/topic empty "11 101 42 $INTEGRATION" "101=push failure"
row "a seed from a run still in progress is not used"      none true  fix/topic empty "11 101 42 $INTEGRATION" "101=push null"
row "a running run's first, then a passed one's"          102  true  fix/topic empty "11 101 42 $INTEGRATION;12 102 42 $INTEGRATION" "101=push null,102=push success"
row "a fork's first, then this repository's"               102  true  fix/topic empty "11 101 77 $INTEGRATION;12 102 42 $INTEGRATION" "101=push success,102=push success"
row "a topic's first, then the integration branch's"       102  true  fix/topic empty "11 101 42 fix/other;12 102 42 $INTEGRATION" "101=push success,102=push success"
row "the artifacts can't be listed"                        none true  fix/topic empty "11 101 42 $INTEGRATION" "101=push success" "fail-artifacts"
row "the repository can't be read"                         none true  fix/topic empty "11 101 42 $INTEGRATION" "101=push success" "fail-repository"
row "the run can't be read, the next one can"              102  true  fix/topic empty "11 101 42 $INTEGRATION;12 102 42 $INTEGRATION" "102=push success" "fail-run-101"

echo "$cases rows, $failures failed"
[ "$failures" -eq 0 ]
