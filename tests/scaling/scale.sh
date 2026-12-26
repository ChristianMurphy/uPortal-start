#!/usr/bin/env bash
#
# Adds and removes instances of the portal on Kubernetes while people use it. See
# docs/several-instances.md, "The test".
#
#   tests/scaling/scale.sh [--keep] [--no-build] [--users <n>] [--fault no-warm-up|no-pre-stop]
#
# It starts a one-node Kubernetes (k3s) in Docker, with PostgreSQL and Valkey next to it, puts the
# deployed Tomcat of this checkout into the image of docker/Dockerfile, and applies
# docs/scaling/kubernetes.yaml, with two changes: the name of the image, and smaller requests for
# processors and memory, so that three instances fit on one machine. Then signed-in users
# (load.mjs) browse while the test
#
#   1. goes from 1 instance to 3,
#   2. goes from 3 instances to 1,
#   3. replaces that instance with a new one, as an update does.
#
# It passes when no request failed, every user stayed signed in, and the instances formed one
# cluster. Sessions are in Valkey. It also counts the connections to PostgreSQL every two seconds
# (connections.txt).
#
# Options:
#   --keep        leave everything running
#   --no-build    use the image of an earlier run with --keep
#   --users <n>   how many people browse at the same time (default 12)
#   --fault <f>   take a piece away. The test must then fail, or show the slow requests:
#                 no-warm-up  the instances are ready before they have loaded a page (only reported)
#                 no-pre-stop an instance closes its port before the load balancer knows
#
# Needs Docker (with privileged containers), Node.js, about 8 GB of free memory, and a deployed
# Tomcat for PostgreSQL:  ./gradlew -PdbVendor=postgres-18 tomcatInstall tomcatDeploy. Results are in
# build/scaling/.
#
set -euo pipefail

cd "$(dirname "$0")/../.."
OUT=build/scaling
K3S_IMAGE=rancher/k3s:v1.34.2-k3s1
# The images that k3s itself starts, and Traefik, its load balancer
K3S_NEEDS="rancher/mirrored-pause:3.6 rancher/mirrored-coredns-coredns:1.13.1
    rancher/local-path-provisioner:v0.0.32 rancher/klipper-helm:v0.9.10-build20251111
    rancher/mirrored-library-traefik:3.5.1 rancher/klipper-lb:v0.4.13"
POSTGRES_IMAGE=$(sed -n 's/^container.image=//p' tests/db/vendors/postgres-18.properties)
VALKEY_IMAGE=valkey/valkey:9.2.2-alpine
PORTAL_IMAGE=uportal-scaling:test
NETWORK=uportal-scaling
PORT=${SCALING_PORT:-8480}
URL=http://localhost:$PORT/uPortal

KEEP=false
BUILD=true
USERS=12
FAULT=
while [ $# -gt 0 ]; do
    case "$1" in
        --keep) KEEP=true ;;
        --no-build) BUILD=false ;;
        --users) USERS=$2; shift ;;
        --fault) FAULT=$2; shift ;;
        *) sed -n '2,37p' "$0"; exit 2 ;;
    esac
    shift
done
case "$FAULT" in ''|no-warm-up|no-pre-stop) ;; *) echo "Unknown fault $FAULT" >&2; exit 2 ;; esac

LOAD=
SAMPLER=
cleanup() {
    [ -z "$LOAD" ] || kill "$LOAD" 2> /dev/null || true
    [ -z "$SAMPLER" ] || kill "$SAMPLER" 2> /dev/null || true
    if [ "$KEEP" = false ]; then
        docker rm -fv scaling-k3s scaling-postgres scaling-valkey > /dev/null 2>&1 || true
        docker network rm "$NETWORK" > /dev/null 2>&1 || true
    fi
}
trap cleanup EXIT

log() { echo "[$(date +%T)] $*" | tee -a "$OUT/results.txt"; }
fail() {
    log "FAILED: $*"
    if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::error title=Scaling::$*"; fi
    exit 1
}
kubectl() { docker exec -i scaling-k3s kubectl "$@"; }
address() { docker inspect -f "{{(index .NetworkSettings.Networks \"$NETWORK\").IPAddress}}" "$1"; }

wait_for() {  # wait_for <seconds> <what> <command...>
    local end=$((SECONDS + $1)) what=$2
    shift 2
    until "$@" > /dev/null 2>&1; do
        if [ "$SECONDS" -gt "$end" ]; then
            docker logs --tail 20 scaling-k3s 2>&1 | cut -c1-300
            fail "$what doesn't start"
        fi
        sleep 1
    done
}

start_services() {
    docker rm -fv scaling-k3s scaling-postgres scaling-valkey > /dev/null 2>&1 || true
    docker network inspect "$NETWORK" > /dev/null 2>&1 || docker network create "$NETWORK" > /dev/null
    docker run -d --name scaling-postgres --network "$NETWORK" -e POSTGRES_DB=uportal -e POSTGRES_USER=uportal \
        -e POSTGRES_PASSWORD=uportal -p 15418:5432 "$POSTGRES_IMAGE" -c max_connections=300 > /dev/null
    docker run -d --name scaling-valkey --network "$NETWORK" "$VALKEY_IMAGE" valkey-server --save '' > /dev/null
    etc/db/dump.sh init postgresql scaling-postgres -- -PdbVendor=postgres-18 | tail -n 1
}

start_kubernetes() {
    docker run -d --name scaling-k3s --privileged --network "$NETWORK" -p "$PORT:80" \
        --tmpfs /run --tmpfs /var/run -v "$PWD/tests/scaling/containerd.toml:/var/lib/rancher/k3s/agent/etc/containerd/config-v3.toml.tmpl:ro" \
        "$K3S_IMAGE" server --disable=metrics-server > /dev/null
    local image
    # shellcheck disable=SC2086 # one image per word
    for image in $K3S_NEEDS; do docker image inspect "$image" > /dev/null 2>&1 || docker pull -q "$image"; done
    wait_for 120 "containerd" docker exec scaling-k3s ctr -n k8s.io images ls
    # From this Docker, so that the node doesn't pull anything
    # shellcheck disable=SC2086
    docker save $K3S_NEEDS "$PORTAL_IMAGE" |
        docker exec -i scaling-k3s ctr -n k8s.io images import --platform "linux/$(docker version -f '{{.Server.Arch}}')" - > /dev/null
    wait_for 300 "Traefik" kubectl -n kube-system rollout status deployment/traefik --timeout=5s
}

settings() {  # portal.home for the instances
    rm -rf "$OUT/settings"
    mkdir -p "$OUT/settings"
    cp .gradle/tomcat/portal/*.properties "$OUT/settings/"
    sed -i "s#^hibernate.connection.url=.*#hibernate.connection.url=jdbc:postgresql://$(address scaling-postgres):5432/uportal#" \
        "$OUT/settings/global.properties"
    cat >> "$OUT/settings/uPortal.properties" << PROPERTIES

org.apereo.portal.session.redis.host=$(address scaling-valkey)
org.apereo.portal.session.redis.port=6379
org.apereo.portal.warmup.enabled=$([ "$FAULT" = no-warm-up ] && echo false || echo true)
org.apereo.portal.warmup.userName=student
org.apereo.portal.warmup.password=student
PROPERTIES
    tar -C "$OUT" -cf - settings | docker exec -i scaling-k3s tar -C /tmp -xf -
    kubectl create secret generic uportal-settings --from-file=/tmp/settings > /dev/null
}

deploy() {
    local manifest=$OUT/kubernetes.yaml
    # The autoscaler would work against the test, which sets the number of instances itself
    sed -e "s#image: registry.example.edu/uportal:.*#image: $PORTAL_IMAGE#" \
        -e 's#requests: {cpu: "1", memory: 2Gi}#requests: {cpu: 250m, memory: 1Gi}#' \
        -e 's#-Xms1g -Xmx1g#-Xms512m -Xmx768m#' \
        -e '/^# Needs the metrics server/,$d' docs/scaling/kubernetes.yaml > "$manifest"
    grep -q "image: $PORTAL_IMAGE" "$manifest" && grep -q 'cpu: 250m' "$manifest" &&
        ! grep -q "kind: HorizontalPodAutoscaler" "$manifest" || fail "docs/scaling/kubernetes.yaml changed, and the test with it has to"
    if [ "$FAULT" = no-pre-stop ]; then
        sed -i 's/"touch .*; sleep 15"/"true"/' "$manifest"
        grep -q 'sh, -c, "true"' "$manifest" || fail "the fault $FAULT isn't in the manifest"
    fi
    # Kubernetes checks the whole file, the autoscaler too
    kubectl apply --dry-run=server -f - < docs/scaling/kubernetes.yaml > /dev/null ||
        fail "Kubernetes refuses docs/scaling/kubernetes.yaml"
    kubectl apply -f - < "$manifest" > /dev/null
    kubectl rollout status deployment/uportal --timeout=400s > /dev/null || fail "the first instance isn't ready"
    # Traefik hears of the instance a moment later
    wait_for 60 "The way through Traefik" curl -fs "$URL/health-check/ready"
}

scale() {  # scale <number>:  and wait until the instances are ready, or gone
    local start=$SECONDS
    log "to $1 instance(s)"
    kubectl scale deployment/uportal --replicas="$1" > /dev/null
    kubectl rollout status deployment/uportal --timeout=400s > /dev/null || fail "$1 instances aren't ready"
    until [ "$(kubectl get pods -l app=uportal --no-headers | wc -l)" -eq "$1" ]; do sleep 1; done
    log "$1 instance(s) after $((SECONDS - start)) s"
}

update() {  # replaces every instance
    local start=$SECONDS before
    before=$(kubectl get pods -l app=uportal -o name)
    log "a new version"
    kubectl rollout restart deployment/uportal > /dev/null
    kubectl rollout status deployment/uportal --timeout=400s > /dev/null || fail "the new instance isn't ready"
    kubectl wait --for=delete "$before" --timeout=100s > /dev/null || fail "$before doesn't end"
    log "replaced after $((SECONDS - start)) s"
}

count_connections() {
    local count
    while :; do
        count=$(docker exec scaling-postgres psql -U uportal -Atc \
            "select count(*) from pg_stat_activity where datname = 'uportal' and pid <> pg_backend_pid()") &&
            echo "$(date +%T) $count" >> "$OUT/connections.txt"
        sleep 2
    done
}
most_connections() { cut -d ' ' -f 2 "$OUT/connections.txt" | sort -n | tail -n 1; }

# The number of servers in the last cluster view that an instance logged
cluster_size() { kubectl exec "$1" -- sh -c 'grep -h "cluster view" /tomcat/logs/portal/portal.log' | tail -n 1 | sed 's/.*| *[0-9]*\] (\([0-9]*\)).*/\1/'; }
one_cluster() {  # one_cluster <number>
    local pod
    for pod in $(kubectl get pods -l app=uportal -o name); do [ "$(cluster_size "$pod")" = "$1" ] || return 1; done
}
check_cluster() {
    for _ in $(seq 60); do
        if one_cluster "$1"; then log "one cluster of $1"; return 0; fi
        sleep 1
    done
    fail "the instances aren't one cluster of $1"
}

rm -rf "$OUT"
mkdir -p "$OUT"
grep -q '^hibernate.connection.driver_class=org.postgresql.Driver' .gradle/tomcat/portal/global.properties ||
    fail "the deployed Tomcat isn't for PostgreSQL:  ./gradlew -PdbVendor=postgres-18 tomcatInstall tomcatDeploy"
start_services
if [ "$BUILD" = true ]; then docker build -q -f docker/Dockerfile -t "$PORTAL_IMAGE" . > /dev/null; fi
start_kubernetes
settings
deploy
log "the first instance is ready"

node tests/scaling/load.mjs --url "$URL" --users "$USERS" --out "$OUT" > "$OUT/load.log" 2>&1 &
LOAD=$!
count_connections 2> /dev/null &
SAMPLER=$!
sleep 45
log "$(most_connections) database connections at most with 1 instance"
scale 3
check_cluster 3
sleep 60
scale 1
check_cluster 1
log "$(most_connections) database connections at most with 3 instances"
sleep 20
update
check_cluster 1
sleep 20
kill -TERM "$LOAD"
status=0
wait "$LOAD" || status=$?
LOAD=
log "$(tail -n 1 "$OUT/load.log")"
node tests/scaling/report.mjs "$OUT" | tee -a "$OUT/results.txt"
[ "$status" -eq 0 ] || fail "requests failed, see $OUT/failures.txt:  $(head -n 3 "$OUT/failures.txt" | tr '\n' ';')"
log "OK: no request failed"
