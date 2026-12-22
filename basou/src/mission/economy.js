// 所持金・持ち物・評判・年金・統計・店の売買。UIは catalog()/sellList()/buy()/sell() だけ見ればよい。
import { clamp, isPlayer, playerPos } from './util.js';

const REP_TITLES = [[-60, '村八分寸前'], [-25, '要注意人物'], [15, 'ふつうのばあさん'], [45, '頼れるばあさん'], [80, '村の顔'], [101, '八重咲の守り神']];
const CRIME_REP = { assault: 1.2, theft: 1.5, carjack: 2, hitrun: 2.5, property: 0.6, shoot: 2, trespass: 0.5, police: 1 };
const ONE = new Set(['hat', 'wear', 'key']);   // 一つあれば足りる品
export const PENSION = 6500;            // 偶数日に入る

export function freshStats() {
  return { playSec: 0, walkM: 0, driveM: 0, horseM: 0, earned: 0, spent: 0, downs: 0, breaks: 0, stolen: 0, stolenYen: 0, borrowed: 0, crashes: 0, wrecked: 0, kos: 0, arrests: 0,
    topSpeed: 0, maxWanted: 0, bestJump: 0, bets: 0, betsWon: 0, betPaid: 0, fish: 0, daikon: 0, mujinPaid: 0, mujinTaken: 0, vendKick: 0, slept: 0, baths: 0, deliveries: 0, pension: 0, tips: 0 };
}

export default (game) => {
  const D = () => game.data.shops || { items: {}, shops: {} };
  let S, lastPos = null, repT = 0;
  const mk = () => ({ yen: D().startYen ?? 3000, items: {}, rep: 0, wear: { hat: null, wear: null }, owned: {}, flags: {}, stats: freshStats(), pensionDay: 0 });
  const api = {
    name: 'economy', order: 260,
    init() {
      game.economy = api; S = mk();
      const ev = game.events, st = () => S.stats;
      ev.on('crime', (e) => { if (e?.by && !isPlayer(game, e.by)) return; api.addRep(-(CRIME_REP[e?.type] ?? 1) * clamp(e?.severity ?? 1, 1, 5) * 0.35, null); });
      ev.on('actor:down', (e) => { if (isPlayer(game, e?.by) && !isPlayer(game, e?.actor)) st().downs++; });
      ev.on('prop:break', (e) => { if (isPlayer(game, e?.by)) st().breaks++; });
      ev.on('player:ko', () => { st().kos++; });
      ev.on('player:arrested', () => { st().arrests++; });
      ev.on('player:enterVehicle', (e) => { const v = e?.v; if (v && !v._umeKnown) { v._umeKnown = true; if (!v.owned && !['seniorcar', 'seniorcar_mod'].includes(v.type)) st().borrowed++; } });
      ev.on('vehicle:crash', (e) => { if (e?.v && e.v === game.player?.vehicle) st().crashes++; });
      ev.on('vehicle:destroyed', () => { st().wrecked++; });
      ev.on('wanted', (e) => { st().maxWanted = Math.max(st().maxWanted, e?.level || 0); });
      ev.on('stunt', (e) => { if (e?.kind === 'jump') st().bestJump = Math.max(st().bestJump, e.value || 0); });
    },
    get yen() { return S.yen; }, get items() { return S.items; }, get rep() { return S.rep; }, get stats() { return S.stats; }, get wear() { return S.wear; }, get flags() { return S.flags; }, get owned() { return S.owned; },
    repTitle() { return REP_TITLES.find((r) => S.rep < r[0] + 0.001)?.[1] || REP_TITLES[5][1]; },
    itemDef: (id) => D().items[id] || null,
    // --- 金
    add(n, reason = '') {
      n = Math.round(n); if (!Number.isFinite(n) || !n) return S.yen;
      const was = S.yen; S.yen = Math.max(0, S.yen + n); const d = S.yen - was;
      if (d > 0) S.stats.earned += d; else S.stats.spent -= d;
      game.events.emit('yen', { total: S.yen, delta: d, reason }); return S.yen;
    },
    spend(n, reason = '') { n = Math.round(n); if (!Number.isFinite(n) || n < 0 || S.yen < n) return false; if (n) api.add(-n, reason); return true; },
    // --- 持ち物
    addItem(id, n = 1) {
      const d = api.itemDef(id); if (!d) return 0;
      const cur = S.items[id] || 0, v = Math.max(0, ONE.has(d.kind) ? Math.min(1, cur + n) : Math.min(99, cur + n));
      if (v) S.items[id] = v; else delete S.items[id];
      if (n > 0 && d.kind === 'loot') { S.stats.stolen += n; S.stats.stolenYen += (d.sell || 0) * n; }
      if (n > 0 && (d.kind === 'hat' || d.kind === 'wear')) S.owned[id] = true;
      game.events.emit('item', { id, n, count: v }); return v;
    },
    hasItem: (id, n = 1) => (S.items[id] || 0) >= n,
    count: (id) => S.items[id] || 0,
    /** 持ち物画面用 */
    inventory() { return Object.entries(S.items).map(([id, n]) => ({ id, n, ...api.itemDef(id), worn: S.wear.hat === id || S.wear.wear === id, usable: ['food', 'hat', 'wear'].includes(api.itemDef(id)?.kind) || !!api.itemDef(id)?.heal })); },
    /** 使う: 食べる／着る・脱ぐ */
    use(id) {
      const d = api.itemDef(id); if (!d || !api.hasItem(id)) return { ok: false, msg: '持っていない。' };
      if (d.kind === 'hat' || d.kind === 'wear') { const slot = d.kind; S.wear[slot] = S.wear[slot] === id ? null : id; game.events.emit('wear', { ...S.wear }); return { ok: true, msg: S.wear[slot] ? `${d.name}を身につけた。` : `${d.name}を脱いだ。` }; }
      if (d.heal) { const p = game.player; if (p && api.hpRatio() >= 1 && !(d.stamina > 30)) return { ok: false, msg: '腹はふくれている。' }; api.addItem(id, -1); api.heal(d.heal, d.stamina || 0); game.audio?.play?.('eat'); if (!p?.vehicle) p?.character?.oneShot?.('eat', { upper: true }); return { ok: true, msg: `${d.name}をいただいた。` }; }
      return { ok: false, msg: '今は使えない。' };
    },
    hpRatio() { const p = game.player, a = p?.actor; const m = a?.maxHp || p?.maxHp || 100; return (a?.hp ?? p?.hp ?? m) / m; },
    heal(hp, stamina = 0) {
      const p = game.player; if (!p) return; const a = p.actor;
      if (p.heal) p.heal(hp); else { const m = a?.maxHp || 100; if (a) a.hp = Math.min(m, (a.hp ?? m) + hp); if (Object.getOwnPropertyDescriptor(p, 'hp')?.writable) p.hp = Math.min(m, p.hp + hp); }
      if (stamina && Number.isFinite(p.stamina)) { try { const m = p.maxStamina || 100; p.stamina = Math.min(m, p.stamina + stamina * (m / 100)); } catch { /* 読み取り専用 */ } }
      game.fx?.burst?.('star', a?.pos || playerPos(game), { scale: 0.5 });
    },
    hasPerk(k) { return [S.wear.hat, S.wear.wear].some((id) => id && api.itemDef(id)?.perk === k); },
    // --- 評判 −100..100
    addRep(n, why = '') { const b = S.rep; S.rep = clamp(S.rep + n, -100, 100); if (Math.abs(S.rep - b) > 0.01) game.events.emit('rep', { rep: S.rep, delta: S.rep - b, why, title: api.repTitle() }); return S.rep; },
    priceMult() { return S.rep >= 0 ? 1 - 0.12 * (S.rep / 100) : 1 + 0.25 * (-S.rep / 100); },
    // --- 店
    shopOpen(id) { const s = D().shops[id], h = game.sky?.hour; if (!s) return false; if (!s.open || h == null) return true; return h >= s.open[0] && h < s.open[1]; },
    /** 買える物の一覧 [{id,label,sub,cost,enabled,why,icon,kind:'item'|'service'}] */
    catalog(id) {
      const s = D().shops[id]; if (!s) return []; const m = api.priceMult(), out = [];
      for (const v of s.services || []) {
        let why = ''; const cost = v.once && S.flags[v.id] ? 0 : Math.round(v.price * m / 10) * 10;
        if (v.once && S.flags[v.id]) why = '済んでいる'; else if (v.needsVehicle && !api.nearVehicle()) why = '乗り物を近くへ'; else if (S.yen < cost) why = 'お金が足りない';
        out.push({ id: v.id, kind: 'service', label: v.name, sub: why || v.desc, cost, enabled: !why, why, icon: v.icon });
      }
      for (const iid of s.sells || []) {
        const d = api.itemDef(iid); if (!d) continue; const cost = Math.max(10, Math.round(d.price * m / 10) * 10); let why = '';
        if (ONE.has(d.kind) && S.owned[iid]) why = '持っている'; else if (d.kind === 'ammo' && !api.hasWeapon(d.weapon)) why = '銃を持っていない'; else if (S.yen < cost) why = 'お金が足りない';
        out.push({ id: iid, kind: 'item', label: d.name, sub: why || d.desc, cost, enabled: !why, why, icon: d.icon, have: api.count(iid) });
      }
      return out;
    },
    hasWeapon(w) { const inv = game.player?.inventory; if (S.flags['w_' + w]) return true; if (!inv) return false; return Array.isArray(inv) ? inv.some((x) => (x.id || x) === w) : inv instanceof Map ? inv.has(w) : inv instanceof Set ? inv.has(w) : !!inv[w] || !!inv.weapons?.[w]; },
    buy(shopId, rowId) {
      const r = api.catalog(shopId).find((x) => x.id === rowId); if (!r) return { ok: false, msg: '置いていない。' }; if (!r.enabled) return { ok: false, msg: r.why };
      if (r.kind === 'service') return api._service(shopId, r);
      const d = api.itemDef(rowId); if (!api.spend(r.cost, 'shop')) return { ok: false, msg: 'お金が足りない' };
      api.grant(rowId); game.audio?.play?.('buy'); return { ok: true, msg: `${d.name}を買った。` };
    },
    /** 品を渡す（武器なら装備へ） */
    grant(id, n = 1) {
      const d = api.itemDef(id); if (!d) return;
      if (d.kind === 'weapon' || d.kind === 'ammo') { S.flags['w_' + d.weapon] = true; game.player?.giveWeapon?.(d.weapon, d.ammo * n || Infinity); }
      else { api.addItem(id, n); if ((d.kind === 'hat' || d.kind === 'wear') && S.wear[d.kind] !== id) { S.wear[d.kind] = id; game.events.emit('wear', { ...S.wear }); } }
    },
    /** 売れる物 */
    sellList(shopId) {
      const s = D().shops[shopId]; if (!s?.buys) return [];
      return Object.entries(S.items).filter(([id]) => { const d = api.itemDef(id); return d?.sell && (s.buys.includes(d.kind) || (s.buys.includes('veg') && d.icon === 'veg')); })
        .map(([id, n]) => { const d = api.itemDef(id); return { id, n, label: `${d.name}${n > 1 ? ` ×${n}` : ''}`, sub: d.desc, price: api.sellPrice(shopId, id), icon: d.icon }; });
    },
    sellPrice(shopId, id) { const s = D().shops[shopId], d = api.itemDef(id); return Math.round((d?.sell || 0) * (s?.rate ?? 1) * (1 + 0.05 * clamp(S.rep, 0, 100) / 100) / 10) * 10; },
    sell(shopId, id, n = 1) {
      const r = api.sellList(shopId).find((x) => x.id === id); if (!r) return { ok: false, msg: 'それは買い取れない。' };
      n = clamp(n | 0, 1, r.n); if (S.wear.hat === id) S.wear.hat = null; if (S.wear.wear === id) S.wear.wear = null;
      const d = api.itemDef(id); if (ONE.has(d.kind)) { delete S.owned[id]; game.events.emit('wear', { ...S.wear }); }
      api.addItem(id, -n); api.add(r.price * n, 'sell'); game.audio?.play?.('coin'); game.events.emit('sold', { shop: shopId, id, n, yen: r.price * n });
      return { ok: true, msg: `${d.name}が${(r.price * n).toLocaleString('ja-JP')}円になった。` };
    },
    nearVehicle() { if (game.player?.vehicle) return game.player.vehicle; const p = playerPos(game); return p ? game.vehicles?.nearest?.(p.x, p.z, 14, (v) => v.type !== 'horse' && !v.driver) || null : null; },
    _service(shopId, r) {
      const v = api.nearVehicle(); if (!api.spend(r.cost, r.id)) return { ok: false, msg: 'お金が足りない' };
      const heal = (k) => { if (!v) return; const m = v.maxHp || v.actor?.maxHp || v.def?.hp || 100; if (v.repair) v.repair(k >= 1); else { try { v.hp = Math.min(m, (v.hp ?? m) + m * k); } catch { /* 読み取り専用 */ } if (v.actor) v.actor.hp = Math.min(m, (v.actor.hp ?? m) + m * k); } if ('burning' in v && k >= 1) { try { v.burning = false; } catch { /* - */ } } };
      let msg = '済んだ。';
      if (r.id === 'heal') { api.heal(999, 100); msg = '点滴が効いた。'; }
      else if (r.id === 'repair') { heal(1); msg = '新品同様。元が新品ではないが。'; }
      else if (r.id === 'wash') { heal(0.5); msg = '顔が映るようになった。'; }
      else if (r.id === 'repaint') { heal(0.3); api.repaint(v); game.wanted?.clear?.(); msg = '色が変わった。駐在は気づかない。'; }
      else if (r.id === 'mod_senior') { S.flags.mod_senior = true; game.events.emit('seniormod', {}); msg = '丸山「説明書は捨ててくれ」'; }
      else if (r.id === 'mod_boost') { if (v) { v.boostMod = 1.25; if (v.def) { v.def = { ...v.def, enginePower: (v.def.enginePower || 1) * 1.25, topSpeed: (v.def.topSpeed || 10) * 1.2 }; } } msg = '音だけでなく速さも変わった。'; }
      else if (r.id === 'call_senior' || r.id === 'rent_keitora') { const t = r.id === 'rent_keitora' ? 'keitora' : S.flags.mod_senior ? 'seniorcar_mod' : 'seniorcar'; const ok = game.activities?.deliverVehicle?.(t, 'garage'); msg = ok ? '表に回しておいた。' : '表が片づいたら回す。'; if (!ok) { api.add(r.cost, 'refund'); return { ok: false, msg }; } }
      else if (r.id === 'bath') return game.activities?.bathe?.() || { ok: true, msg: 'いい湯だった。' };
      game.events.emit('service', { shop: shopId, id: r.id, v }); return { ok: true, msg };
    },
    repaint(v) {
      if (!v) return; const COL = [0x9a2f2a, 0x2f5a7d, 0xd8d4c6, 0x3d6b4a, 0x57427a, 0xc9a227, 0x2a2c30], c = COL[S.stats.spent % COL.length];
      if (v.setColor) v.setColor(c); else v.object?.traverse?.((o) => { const m = o.material; if (m?.name && /paint|body|塗/i.test(m.name)) { o.material = m.clone(); o.material.color?.setHex?.(c); } });
    },
    // --- 年金: 偶数日の朝に村へ届く。よろず屋で受け取る（たまる）
    pensionDue() { const d = game.sky?.day ?? 1; return Math.max(0, Math.floor(d / 2) - Math.floor(S.pensionDay / 2)); },
    claimPension() { const n = api.pensionDue(); if (!n) return 0; S.pensionDay = game.sky?.day ?? 1; const y = n * PENSION; S.stats.pension += y; api.add(y, 'pension'); game.events.emit('pension', { yen: y }); return y; },
    // --- 保存
    serialize: () => JSON.parse(JSON.stringify(S)),
    restore(d) {
      const b = mk(); S = { ...b, ...d, stats: { ...b.stats, ...(d?.stats || {}) }, wear: { ...b.wear, ...(d?.wear || {}) }, items: {}, flags: { ...(d?.flags || {}) }, owned: { ...(d?.owned || {}) } };
      S.yen = Number.isFinite(S.yen) ? Math.max(0, Math.round(S.yen)) : b.yen; S.rep = Number.isFinite(S.rep) ? clamp(S.rep, -100, 100) : 0;
      for (const [k, n] of Object.entries(d?.items || {})) if (api.itemDef(k) && n > 0) S.items[k] = Math.min(99, n | 0);
      lastPos = null; game.events.emit('yen', { total: S.yen, delta: 0, reason: 'load' }); game.events.emit('wear', { ...S.wear });
    },
    reset() { api.restore(null); },
    update(dt) {
      if (game.state !== 'play') { lastPos = null; return; }
      const st = S.stats; st.playSec += dt; const p = playerPos(game); if (!p) return;
      if (lastPos) {
        const d = Math.hypot(p.x - lastPos.x, p.z - lastPos.z), v = game.player?.vehicle;
        if (d < 2) { if (v?.type === 'horse') st.horseM += d; else if (v) st.driveM += d; else st.walkM += d; if (v && dt > 0) { const k = Math.abs(v.speed || 0) * 3.6; if (k < 400 && k > st.topSpeed) st.topSpeed = k; } }
        lastPos.x = p.x; lastPos.z = p.z;
      } else lastPos = { x: p.x, z: p.z };
      repT += dt; if (repT > 1) { repT = 0; if (api.hasPerk('regen') && api.hpRatio() < 1 && !game.player?.down) { const a = game.player?.actor; if (game.player?.heal) game.player.heal(1, true); else if (a) a.hp = Math.min(a.maxHp || 100, a.hp + 1); } if (S.rep < 0) S.rep = Math.min(0, S.rep + 0.01); }
    },
  };
  game.economy = api; S = mk();
  return api;
};
