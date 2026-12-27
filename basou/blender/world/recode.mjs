// meshopt GLB の詰め直し(建物用): 同じ種類のビューを1本にまとめ、頂点は符号化 v1、色は輝度・色差フィルタ(5bit)で持つ。
// 拡張名は EXT_meshopt_compression のまま。three.js r188 と gltf-transform+meshoptimizer 1.x の復号器で読める(v1 と COLOR は旧い復号器では読めない)
export async function recode(buf, { MeshoptEncoder: E, MeshoptDecoder: D }, colorBits = 5) {
  const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString()), bin = buf.subarray(28 + jl), X = 'EXT_meshopt_compression', groups = new Map(), plain = [], map = [], colorView = new Set();
  for (const m of j.meshes) for (const p of m.primitives) if (p.attributes.COLOR_0 !== undefined) colorView.add(j.accessors[p.attributes.COLOR_0].bufferView);
  for (const a of j.accessors) if (colorView.has(a.bufferView) && (a.componentType !== 5121 || a.byteOffset)) throw new Error('色の形式が想定外');
  j.bufferViews.forEach((v, i) => {
    const x = v.extensions?.[X]; if (!x) { plain.push([i, bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), v]); return; }
    const r = new Uint8Array(x.count * x.byteStride), col = colorView.has(i); D.decodeGltfBuffer(r, x.count, x.byteStride, bin.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength), x.mode, 'NONE');
    if (x.mode === 'INDICES') throw new Error('INDICES は未対応'); const filter = col ? 'COLOR' : x.filter || 'NONE', k = [x.mode, x.byteStride, filter, v.target || 0].join(); if (!groups.has(k)) groups.set(k, { mode: x.mode, stride: x.byteStride, filter, target: v.target, len: 0, bs: v.byteStride, a: [] }); const g = groups.get(k); map[i] = [k, g.len]; g.a.push(r); g.len += r.length;
  });
  const out = [], views = []; let off = 0, foff = 0; const put = (b) => { const o = off; out.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { out.push(Buffer.alloc(pad)); off += pad; } return o; }, vi = new Map(), pv = [];
  for (const [k, g] of groups) {
    let r = new Uint8Array(g.len), q = 0; for (const a of g.a) { r.set(a, q); q += a.length; } const n = g.len / g.stride; let e;
    if (g.mode === 'TRIANGLES') e = E.encodeIndexBuffer(r, n, g.stride); else { if (g.filter === 'COLOR') { const f = new Float32Array(n * 4); for (let i = 0; i < f.length; i++) f[i] = i % 4 === 3 ? 1 : r[i] / 255; r = E.encodeFilterColor(f, n, 4, colorBits); } e = E.encodeVertexBufferLevel(r, n, g.stride, 3, 1); }
    vi.set(k, views.length); const x = { buffer: 0, byteOffset: put(Buffer.from(e)), byteLength: e.length, mode: g.mode, byteStride: g.stride, count: n }; if (g.filter !== 'NONE') x.filter = g.filter; const v = { buffer: 1, byteOffset: foff, byteLength: g.len, extensions: { [X]: x } }; if (g.bs) v.byteStride = g.bs; if (g.target) v.target = g.target; views.push(v); foff += g.len + (4 - g.len % 4) % 4;
  }
  for (const [i, b, v] of plain) { pv[i] = views.length; views.push({ buffer: 0, byteOffset: put(b), byteLength: b.length, ...(v.byteStride ? { byteStride: v.byteStride } : {}), ...(v.target ? { target: v.target } : {}) }); }
  for (const a of j.accessors) { if (a.bufferView === undefined) continue; const m = map[a.bufferView]; if (m) { a.byteOffset = (a.byteOffset || 0) + m[1]; a.bufferView = vi.get(m[0]); } else a.bufferView = pv[a.bufferView]; if (!a.byteOffset) delete a.byteOffset; if (!a.normalized) delete a.normalized; if (!a.name) delete a.name; }
  for (const t of j.images || []) if (t.bufferView !== undefined) t.bufferView = pv[t.bufferView]; for (const m of j.meshes) { if (!m.name) delete m.name; for (const p of m.primitives) if (p.mode === 4) delete p.mode; }
  for (const n of j.nodes) { if (n.translation) n.translation = n.translation.map((v) => +v.toFixed(4)); if (n.rotation) n.rotation = n.rotation.map((v) => +v.toFixed(5)); if (n.scale) n.scale = n.scale.map((v) => +v.toPrecision(6)); if (n.extras) delete n.extras.col; if (n.name === 'k' || n.name === '') delete n.name; if (n.extras && !Object.keys(n.extras).length) delete n.extras; }
  j.bufferViews = views; j.buffers = [{ byteLength: off }, { byteLength: foff, extensions: { [X]: { fallback: true } } }];
  let js = Buffer.from(JSON.stringify(j)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - js.length % 4, 32)]); const h = Buffer.alloc(20), h2 = Buffer.alloc(8), B = Buffer.concat(out); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + B.length, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16); h2.writeUInt32LE(B.length, 0); h2.writeUInt32LE(0x4e4942, 4); return Buffer.concat([h, js, h2, B]);
}
