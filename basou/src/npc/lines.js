// 台詞の選び分け。直近に使った台詞は避ける。three非依存。
export class Lines {
  constructor(data, rng) { this.d = data?.lines || {}; this.p = data?.police || {}; this.rng = rng; this.recent = []; this.max = 60; }
  from(list) {
    if (!list?.length) return null; let l = null;
    for (let i = 0; i < 6; i++) { l = list[Math.floor(this.rng.next() * list.length)]; if (!this.recent.includes(l)) break; }
    this.recent.push(l); if (this.recent.length > this.max) this.recent.shift(); return l;
  }
  /** 二人の掛け合い。一巡するまで同じものは使わない */
  duet(list) { const u = (this.used ||= []); if (u.length >= list.length) u.length = 0; for (let i = 0; i < 8; i++) { const k = Math.floor(this.rng.next() * list.length); if (!u.includes(k)) { u.push(k); return list[k]; } } return null; }
  pick(cat) { return this.from(this.d[cat]); }
  police(cat) { return this.from(this.p[cat]); }
  /** 状況 c: {hour, weather, wanted, vehicle, weapon, costume, rep, sinceMission, villager} → 台詞 */
  context(c) {
    const r = this.rng, o = _o; o.length = 0; const add = (cat, w) => { if (this.d[cat]?.length) o.push(cat, w); };
    if (c.wanted > 0) add('wantedSeen', 9);
    if (c.vehicle) { const k = VEH[c.vehicle] || 'vehOther'; add(k, 6); }
    else if (c.weapon && c.weapon !== 'fist') add(WPN[c.weapon] || 'weaponOther', GUN.has(c.weapon) ? 4 : 1.4);
    if (c.costume) add('costume', 1.6);
    if (c.sinceMission != null && c.sinceMission < 240) add('afterMission', 2.2);
    if (c.rep > 15) add('repGood', 1.6); else if (c.rep < -15) add('repBad', 2.4);
    if (c.weather === 'rain') add('weatherRain', 2.2); else if (c.weather === 'fog') add('weatherFog', 2.2); else if (c.hour > 11 && c.hour < 15) add('weatherHot', 0.6);
    add(c.hour < 5 || c.hour >= 20 ? 'greetNight' : c.hour < 10 ? 'greetMorning' : c.hour < 16 ? 'greetNoon' : 'greetEvening', 2.4); add('greet', 2.2);
    if (c.villager?.lines?.greet) o.push(c.villager.lines.greet, 4.5);
    let t = 0; for (let i = 1; i < o.length; i += 2) t += o[i]; let x = r.next() * t; for (let i = 0; i < o.length; i += 2) if ((x -= o[i + 1]) <= 0) return this.from(typeof o[i] === 'string' ? this.d[o[i]] : o[i]);
    return this.pick('greet');
  }
}
const _o = [];
const VEH = { keitora: 'vehKeitora', tractor: 'vehTractor', combine: 'vehTractor', patrol: 'vehPatrol', bus: 'vehBus', seniorcar: 'vehSenior', seniorcar_mod: 'vehSenior', horse: 'vehHorse', bulldozer: 'vehBulldozer', sports: 'vehSports', garbage: 'vehGarbage' };
const GUN = new Set(['airgun', 'shotgun', 'rocket']); const WPN = { airgun: 'weaponGun', shotgun: 'weaponGun', rocket: 'weaponRocket', daikon: 'weaponDaikon', kuwa: 'weaponKuwa' };
