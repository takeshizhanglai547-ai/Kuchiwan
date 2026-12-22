// 全アクターの台帳＋空間ハッシュ検索。game.actors
const CELL = 16;
export default (game) => {
  const byId = new Map(), grid = new Map(); let next = 1;
  const key = (x, z) => ((Math.floor(x / CELL) + 512) << 12) | (Math.floor(z / CELL) + 512);
  const api = {
    name: 'actors', order: 30, list: [],
    init() { game.actors = api; },
    add(a) { if (!a.id) a.id = `${a.kind}_${next++}`; a.alive ??= true; a.down ??= false; a.radius ??= 0.35; a.height ??= 1.6; byId.set(a.id, a); api.list.push(a); a._cell = null; api.touch(a); return a; },
    remove(a) { if (!a || !byId.has(a.id)) return; byId.delete(a.id); const i = api.list.indexOf(a); if (i >= 0) api.list.splice(i, 1); grid.get(a._cell)?.delete(a); a._cell = null; },
    get: (id) => byId.get(id) || null,
    touch(a) { const k = key(a.pos.x, a.pos.z); if (k === a._cell) return; grid.get(a._cell)?.delete(a); let s = grid.get(k); if (!s) grid.set(k, s = new Set()); s.add(a); a._cell = k; },
    query(x, z, r, filter = null, out = []) {
      out.length = 0; const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const s = grid.get(((i + 512) << 12) | (j + 512)); if (s) for (const a of s) { const dx = a.pos.x - x, dz = a.pos.z - z, rr = r + a.radius; if (dx * dx + dz * dz <= rr * rr && (!filter || filter(a))) out.push(a); } }
      return out;
    },
    nearest(x, z, r, filter = null) { let best = null, bd = Infinity; for (const a of api.query(x, z, r, filter, _tmp)) { const d = (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2; if (d < bd) { bd = d; best = a; } } return best; },
    update() { for (const a of api.list) api.touch(a); },
  };
  const _tmp = [];
  game.actors = api;
  return api;
};
