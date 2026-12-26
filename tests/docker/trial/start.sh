#!/bin/bash
# start.sh <name> <cpus> <mem> <opts>
D=$(cd "$(dirname "$0")" && pwd); cd "${BENCH_DIR:?}"
docker run -d --name $1 --network host --cpus $2 --memory $3 --read-only --tmpfs /tmp --tmpfs /tomcat/temp --tmpfs /tomcat/work --tmpfs /tomcat/logs --tmpfs /tomcat/webapps/uPortal/WEB-INF/index -v $PWD/cds:/cds -e CATALINA_OPTS="$4" "${IMAGE:-apereo/uportal}" >/dev/null
