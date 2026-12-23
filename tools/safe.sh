#!/bin/bash
# Runs ONE heavy job at a time: refuses if another is running or memory is low, low priority, and stops the job if memory gets tight.
LOCK=/tmp/skycanyon-heavy.lock
if ! mkdir "$LOCK" 2>/dev/null; then
  old=$(cat "$LOCK/pid" 2>/dev/null)
  if [ -n "$old" ] && kill -0 "$old" 2>/dev/null; then echo "REFUSED: another heavy job is running (pid $old)"; exit 75; fi
fi
echo $$ > "$LOCK/pid"; trap 'rm -rf "$LOCK"' EXIT
free() { memory_pressure 2>/dev/null | awk '/free percentage/{gsub("%","");print $NF}'; }
f=$(free); if [ "${f:-0}" -lt 40 ]; then echo "REFUSED: only ${f}% memory free"; exit 76; fi
nice -n 15 "$@" & job=$!
while kill -0 $job 2>/dev/null; do
  sleep 2; f=$(free); if [ "${f:-100}" -lt 25 ]; then echo "STOPPED: memory down to ${f}%"; kill $job; wait $job; exit 77; fi
done
wait $job
