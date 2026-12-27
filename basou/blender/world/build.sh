#!/bin/bash
# 造形一括ビルド: build.sh [tex] [buildings vehicles props nature]
set -e; cd "$(dirname "$0")/../.."; S=/tmp/claude-0/s/591176821164/scratchpad; PY=${BASOU_PY:-$S/bl/bin/python}; O=$S/A/out; mkdir -p $O assets/world/ue
for g in "$@"; do
  if [ $g = tex ]; then for t in trim detail arch_tex bdet leaf; do [ -f blender/world/$t.py ] && tools/heavy.sh $PY blender/world/$t.py; done; continue; fi
  if [ $g = buildings ]; then     # 1棟ずつ作る。BIDS=house_a,store で一部だけ作り直し(残りは前回の OUT/b を使う)
    tools/heavy.sh $PY blender/world/gen.py buildings $BIDS > $O/log_b.txt 2>&1 || { tail -5 $O/log_b.txt; exit 1; }; grep -E "^[a-zA-Z_0-9]+ +tris|not valid|WARN " $O/log_b.txt; node -e "const fs=require('fs'),o={};for(const f of fs.readdirSync('$O/b').filter(f=>f.endsWith('.json')).sort())o[f.slice(0,-5)]=JSON.parse(fs.readFileSync('$O/b/'+f));fs.writeFileSync('$O/buildings.json',JSON.stringify(o))"
    tools/heavy.sh node blender/world/pack.mjs buildings $O/b assets/world/buildings.glb.tmp.glb assets/world/ue/buildings.glb | grep -E "MB|tex"; mv assets/world/buildings.glb.tmp.glb assets/world/buildings.glb; continue
  fi
  if [ $g = vehicles ]; then     # 1台ずつ作る(cars*.py)。VIDS=keitora,sedan で一部だけ作り直し
    W=$S/A2/out/v; tools/heavy.sh $PY blender/world/cars.py ${VIDS:-seniorcar,seniorcar_mod,bicycle,scooter,keitora,keivan,sedan,tractor,combine,patrol,garbage,bus,bulldozer,sports,horse,train} > $O/log_v.txt 2>&1; grep -E "^[a-z_]+ +tris|^!!" $O/log_v.txt
    tools/heavy.sh node blender/world/carpack.mjs assets/world/vehicles.tmp.glb assets/world/ue/vehicles.glb | cut -c1-200; mv assets/world/vehicles.tmp.glb assets/world/vehicles.glb
    node -e "const fs=require('fs'),o={};for(const f of fs.readdirSync('$W').filter(f=>/^[a-z].*\.json\$/.test(f)).sort())o[f.slice(0,-5)]=JSON.parse(fs.readFileSync('$W/'+f));fs.writeFileSync('$O/vehicles.json',JSON.stringify(o))"; node blender/world/models.mjs; continue
  fi
  tools/heavy.sh $PY blender/world/gen.py $g > $O/log_$g.txt 2>&1 || { tail -5 $O/log_$g.txt; exit 1; }; grep -E "^[a-zA-Z_0-9]+ +tris|not valid|WARN " $O/log_$g.txt | grep -v INFO | tail -${TAIL:-100}
  tools/heavy.sh node blender/world/pack.mjs $g $O/$g.glb assets/world/$g.glb.tmp.glb assets/world/ue/$g.glb | grep -E "MB|tex"; mv assets/world/$g.glb.tmp.glb assets/world/$g.glb
done
node blender/world/models.mjs
