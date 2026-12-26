#!/bin/bash
# Alternating starts of the old image and of the new one with an AOT cache, a CDS archive and neither
set -u
D=$(cd "$(dirname "$0")" && pwd); mkdir -p "$BENCH_DIR/cds"; chmod 777 "$BENCH_DIR/cds"
uname -m; lscpu | grep -E "Model name|^CPU\(s\)|Vendor"; free -m | head -2
docker image inspect --format '{{index .RepoTags 0}} {{.Architecture}} {{.Size}}' apereo/uportal:old apereo/uportal
train() { export T0=$(date +%s.%N) MORE=1; "$D/start.sh" tr 4 4g "$2"; echo "train-$1 $("$D/visit.sh")"; docker stop -t 200 tr > /dev/null; docker rm tr > /dev/null; }
train a "-XX:AOTCacheOutput=/cds/app.aot"; train c "-XX:ArchiveClassesAtExit=/cds/app.jsa"; ls -la "$BENCH_DIR/cds"
export T0=0 MORE=; "$D/start.sh" cl 4 4g "-XX:AOTCache=/cds/app.aot -Xlog:class+load:file=/cds/cl.log:tags"; "$D/visit.sh" > /dev/null; docker rm -f cl > /dev/null
sudo chmod -R a+rX "$BENCH_DIR/cds"
python3 -I "$D/cls.py" "$BENCH_DIR/cds/cl.log" aot
old() { IMAGE=apereo/uportal:old "$D/b5.sh" old $c "-Xmx512m"; }
plain() { "$D/b5.sh" plain $c ""; }
aot() { "$D/b5.sh" aot $c "-XX:AOTCache=/cds/app.aot"; }
cds() { "$D/b5.sh" cds $c "-XX:SharedArchiveFile=/cds/app.jsa"; }
for o in "old plain aot cds" "cds aot plain old" "aot old cds plain" "plain cds old aot"; do for c in 2 4; do for x in $o; do $x; done; done; done | tee "$BENCH_DIR/times.txt"
python3 -I "$D/med5.py" "$BENCH_DIR/times.txt"
