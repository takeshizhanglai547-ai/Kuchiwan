#!/usr/bin/env node
// out/<group>.json → data/models.json。 box=[x,y,z,hx,hy,hz,ry] は COL_* と同じ内容(UE/テスト用)
import fs from 'node:fs'; import path from 'node:path'; const O = process.env.BASOU_OUT || '/tmp/claude-0/s/591176821164/scratchpad/A/out', R = path.resolve(import.meta.dirname, '../..'); const M = {};
for (const g of ['buildings', 'vehicles', 'props', 'nature']) { const f = `${O}/${g}.json`; if (fs.existsSync(f)) for (const [id, v] of Object.entries(JSON.parse(fs.readFileSync(f)))) { const { file, size, min, max, cols, tris, lod1, tags, nodes, boxes, ...x } = v; M[id] = { file, size, min, max, cols, tris, lod1, tags, nodes, boxes, ...x }; } }
fs.writeFileSync(R + '/data/models.json', '{\n' + Object.entries(M).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n') + '\n}\n'); console.log(Object.keys(M).length, 'models');
