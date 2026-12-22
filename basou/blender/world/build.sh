#!/bin/bash
# 造形一括ビルド: build.sh [tex] [buildings vehicles props nature]
set -e; cd "$(dirname "$0")/../.."; S=/tmp/claude-0/s/591176821164/scratchpad; PY=${BASOU_PY:-$S/bl/bin/python}; O=$S/A/out; mkdir -p $O assets/world/ue
for g in "$@"; do
  if [ $g = tex ]; then for t in trim detail leaf; do [ -f blender/world/$t.py ] && tools/heavy.sh $PY blender/world/$t.py; done; continue; fi
  tools/heavy.sh $PY blender/world/gen.py $g > $O/log_$g.txt 2>&1 || { tail -5 $O/log_$g.txt; exit 1; }; grep -E "^[a-zA-Z_0-9]+ +tris|not valid|WARN " $O/log_$g.txt | grep -v INFO | tail -${TAIL:-100}
  tools/heavy.sh node blender/world/pack.mjs $g $O/$g.glb assets/world/$g.glb.tmp.glb assets/world/ue/$g.glb | grep -E "MB|tex"; mv assets/world/$g.glb.tmp.glb assets/world/$g.glb
done
node blender/world/models.mjs
