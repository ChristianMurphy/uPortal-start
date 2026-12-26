#!/bin/bash
# bench.sh <label> <image> <cpus> <mem> [CATALINA_OPTS] : one start; prints label, s to health, s to guest page, memory
# read-only root, portal from a read-only bind mount, HSQLDB on the host
S=${BENCH_DIR:?}; mkdir -p "$S/log"; L=$1; I=$2; C=$3; M=$4; O=$5; N=bench-$$
T=$PWD/.gradle/tomcat; mkdir -p $S/cds; U=${BUSER:-0}
t0=$(date +%s.%N)
docker run -d --name $N --network host --cpus $C --memory $M ${RO---read-only} --user $U --tmpfs /tmp --tmpfs /tomcat/work --tmpfs /tomcat/temp --tmpfs /tomcat/logs --tmpfs /tomcat/webapps/uPortal/WEB-INF/index \
  -v $T:/tomcat:ro -v $S/cds:/cds -e CATALINA_OPTS="$O" --entrypoint ${SHELL_IN:-/bin/sh} $I /tomcat/bin/catalina.sh run >/dev/null || exit 1
h=""; g=""; rm -f /tmp/$N.jar
for i in $(seq 1 100000); do [ $(( $(date +%s) - ${t0%.*} )) -gt 150 ] && { echo "$L TIMEOUT"; docker logs $N > $S/log/run-$L.log 2>&1; docker rm -f $N >/dev/null; exit 1; }
  [ "$(docker inspect -f '{{.State.Running}}' $N)" = true ] || { echo "$L DIED"; docker logs $N 2>&1 | tail -5; docker rm $N >/dev/null; exit 1; }
  [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' http://localhost:8080/uPortal/health-check)" = 200 ] && { h=$(date +%s.%N); break; }; sleep 0.2
done
curl -s -L -m 120 -c /tmp/$N.jar -b /tmp/$N.jar http://localhost:8080/uPortal/f/welcome/normal/render.uP | grep -q up-portlet-wrapper && g=$(date +%s.%N)
id=$(docker inspect -f '{{.Id}}' $N); mem=$(docker stats --no-stream --format '{{.MemUsage}}' $N)
anon=$(awk "/^VmRSS/{print int(\$2/1024)}" /proc/$(docker inspect -f "{{.State.Pid}}" $N)/status)
docker logs $N > $S/log/run-$L.log 2>&1
s0=$(date +%s.%N); docker stop -t 40 $N >/dev/null; s1=$(date +%s.%N); rc=$(docker inspect -f '{{.State.ExitCode}}' $N); docker rm $N >/dev/null
python3 -I -c "
import sys
f=lambda x: '%.1f'%(float(x)-$t0) if x else 'none'
print('$L',f('$h'),f('$g'),'stop %.1f rc $rc'%($s1-$s0),'rssMB ${anon:-?}','| $mem')"
