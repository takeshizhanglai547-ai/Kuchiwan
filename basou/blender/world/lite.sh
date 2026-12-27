#!/bin/bash
# 軽い画質(スマホ)用の建物: 瓦・波板を絵に置きかえた版を1棟ずつ作り、assets/lo/buildings.glb へ。先に build.sh tex buildings を済ませておく。 lite.sh [out.glb]
set -e; cd "$(dirname "$0")/../.."; S=/tmp/claude-0/s/591176821164/scratchpad; PY=${BASOU_PY:-$S/bl/bin/python}; O=$S/A/out; L=$S/A/lite; T=${1:-assets/lo/buildings.glb}; mkdir -p $L/out; ln -sf $O/*.png $O/*.json $L/out/ 2>/dev/null || true; rm -f $L/out/buildings.json; export BASOU_LITE=1
for k in 0 1; do BASOU_SCRATCH=$L SHARD_N=2 SHARD=$k tools/heavy.sh $PY blender/world/gen.py buildings $BIDS > $L/log$k.txt 2>&1 & done; wait; grep -hE "Error|not valid" $L/log?.txt && exit 1
tools/heavy.sh node blender/world/pack.mjs buildings $L/out/b $T.tmp.glb | grep -E "MB|tex"; mv $T.tmp.glb $T
