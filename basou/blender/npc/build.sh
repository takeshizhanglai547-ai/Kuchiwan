#!/bin/bash
# 動物GLBの生成。scikit-image を PYTHONPATH に置いておくこと（uv pip install --no-deps --target DIR scikit-image lazy_loader packaging imageio networkx tifffile）
set -e; cd "$(dirname "$0")/../.."; S=${SCRATCH:-/tmp/claude-0/s/591176821164/scratchpad}; mkdir -p assets/world
tools/heavy.sh "$S/bl/bin/python" blender/npc/animals.py "$S/N/animals_raw.glb" | grep verts
node "$S/npm/node_modules/gltfpack/cli.js" -i "$S/N/animals_raw.glb" -o assets/world/animals.glb -cc -kn -km -vp 14 -vn 10 -vc 8
cp "$S/N/animals_raw_ue.glb" ue5/Import/models/animals.glb     # UE用
ls -l assets/world/animals.glb; gzip -9c assets/world/animals.glb | wc -c
