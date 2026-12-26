#!/bin/bash
# visit.sh: wait for the portal, then the guest page a few times and a sign-in with the home page; prints times from $T0
U=http://localhost:8080/uPortal; j=/tmp/v.$$; n(){ date +%s.%N; }
for i in $(seq 800); do [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' $U/health-check)" = 200 ] && break; sleep 0.2; done; h=$(n)
curl -s -L -m 120 -c $j -b $j $U/f/welcome/normal/render.uP | grep -q up-portlet-wrapper && g=$(n) || g=0
s0=$(n); curl -s -L -m 120 -o /tmp/v.out -c $j.s -b $j.s "$U/Login?userName=student&password=student"; s1=$(n); grep -q up-portlet-wrapper /tmp/v.out || s1=0
if [ -n "$MORE" ]; then for i in 1 2 3; do curl -s -L -o /dev/null -c $j -b $j $U/f/welcome/normal/render.uP; done; fi
rm -f $j $j.s; python3 -I -c "print('%.1f %.1f login %.1f'%($h-$T0,$g-$T0,$s1-$s0))"
