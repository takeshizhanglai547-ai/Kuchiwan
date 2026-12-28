// 道の網の突き合わせに使う「正しい答え」を、Web版の roadGraph（src/world/graph.js）そのもので作る。
// 使い方: node roads_ref.mjs <basou のフォルダ>   （tests/test_roads.py が呼ぶ）
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const root = process.argv[2], { roadGraph } = await import(pathToFileURL(path.join(root, 'src/world/graph.js')).href);
const roads = JSON.parse(fs.readFileSync(path.join(root, 'data/world.json'), 'utf8')).roads, G = roadGraph(roads);
let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, pick = () => { const r = roads[Math.floor(rnd() * roads.length)], p = r.pts[Math.floor(rnd() * r.pts.length)]; return [p[0], p[2]]; };
const len = (o) => { let l = 0; for (let i = 1; i < o.length; i++) l += Math.hypot(o[i].x - o[i - 1].x, o[i].z - o[i - 1].z); return l; }, trips = [];
for (let i = 0; i < 300; i++) { const a = pick(), b = pick(); trips.push([a, b, len(G.path(...a, ...b))]); }
process.stdout.write(JSON.stringify({ roads: roads.map((r) => r.pts), nodes: G.nodes.map((n) => [n.x, n.z]), edges: G.edges.map((e) => [Math.min(e.a, e.b), Math.max(e.a, e.b), roads.findIndex((r) => r.id === e.road)]), trips }));
