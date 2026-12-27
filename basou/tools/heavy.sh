#!/bin/bash
# CPUを食う処理を同時4本までに制限する: tools/heavy.sh <command...>
D=/tmp/claude-0/s/591176821164/scratchpad/locks; mkdir -p "$D" 2>/dev/null || { D=${TMPDIR:-/tmp}/basou-locks; mkdir -p "$D"; }
while :; do for i in 1 2 3 4; do exec {fd}>"$D/slot$i"; if flock -n $fd; then "$@"; exit $?; fi; exec {fd}>&-; done; sleep 1; done
