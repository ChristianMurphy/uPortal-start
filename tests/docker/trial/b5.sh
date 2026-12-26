#!/bin/bash
# b5.sh <label> <cpus> <opts>
D=$(cd "$(dirname "$0")" && pwd); cd "${BENCH_DIR:?}"; N=b5; export T0=$(date +%s.%N) MORE=
"$D/start.sh" $N $2 2g "$3" || exit 1
r=$("$D/visit.sh"); p=$(docker inspect -f '{{.State.Pid}}' $N)
c=$(awk '{print ($14+$15)/100}' /proc/$p/stat); m=$(awk '/^VmRSS/{print int($2/1024)}' /proc/$p/status)
w=$(docker logs $N 2>&1 | grep -aciE "\[(warning|error)\]\[(aot|cds)"); docker rm -f $N >/dev/null
echo "$1 $2 $r cpu $c rss $m warn $w"
