#!/bin/bash
# heat.sh <minutes> <pid of an open Canopy to wait for, or 0>: waits until the game is closed, then runs the test in a hidden browser and logs temperatures beside it
D=/home/gregory/canopy/lab/long-range/heat; O=/tmp/claude-1000/s/775015368456/scratchpad/heat; mkdir -p $O; W=${2:-0}
while [ "$W" != 0 ] && kill -0 $W 2>/dev/null; do sleep 5; done
touch $O/running; node /tmp/claude-1000/s/775015368456/scratchpad/lr/grow/serve.mjs > $O/serve.log 2>&1 & SV=$!
( while true; do echo "$(date +%T) cpu $(($(cat /sys/class/thermal/thermal_zone1/temp)/1000)) mhz $(awk '/cpu MHz/{s+=$4;n++}END{printf "%d",s/n}' /proc/cpuinfo) load $(cut -d' ' -f1 /proc/loadavg)"; sleep 10; done ) > $O/temps.txt & TP=$!
A=(--do "$(cat $D/heat.js)" --do "HEAT.work = false" --eval "HEAT.minute(30)" --do "HEAT.work = true"); for i in $(seq 1 ${1:-10}); do A+=(--eval "HEAT.minute()"); done
node /home/gregory/canopy/tools/shoot.mjs 'view.html?q=high' "${A[@]}" > $O/run.txt 2>&1; echo "exit $?" >> $O/run.txt
kill $SV $TP; rm -f $O/running
