// src/game/encounters.js — WHO ARRIVES WHEN, WHERE AND HOW: the encounter table of the four acts
// plus the director that reads it. Pure data + pure logic (no three.js, no DOM); unit-tested in
// tests/encounters.test.mjs, which also checks every position against the arena's colliders.
// Owner: stage / mission lane. The spawning itself (entrances, posts, FX) is src/game/spawner.js.
//
// ACT      ENCOUNTERS[def.id] = { retry, tokens, standDown?, supply?, groups: [GROUP...] }
//   retry      where RETRY FROM CHECKPOINT puts the player (x, z, yaw: 0 faces +Z / the sea)
//   tokens     attack-token caps for the act: how many units of a type may aim + fire at once.
//              This is the difficulty dial: more units alive, but never more incoming fire than this
//   standDown  units left over from the act before lose their uplink and drop (the grid is dead)
//   supply     s after the act start: a resupply pod lands near the player
// GROUP    { id, when: WHEN, sites: [[UNIT...], ...], call?: [en, jp], radio? }
//   strikes    mortar fire on the player: { salvo {n, every, spread} } once, or with { every, first,
//              range } again and again until the act's `spotter` is dead
//   sites      alternatives; the first one whose centre is a fair distance from the player wins
// WHEN     { t }                          s after the act start
//          { after, kills, delay?, max? } `kills` units of group `after` are dead (or `max` s passed)
//          { relaysDown, delay? }         that many relays are destroyed
//          { near, r }                    the player is within r m of relay `near` (or shot it)
//          { signal, delay? }             game event forwarded by the mission ('heavy:phase')
// UNIT     { type, x, z, entry?, ... }    metres, ground level (y = roof height for a perch)
//   entry 'post'   already standing there (default)
//         'drop'   falls out of the haze on retro-thrusters, landing on (x, z)
//         'vault'  jumps off a silo / roof at `from` [x, y, z] and lands on (x, z)
//         'dive'   drones only: starts high in the smoke at `y` and dives in
//         'relay'  relay `relay` launches it out of its mast
//   delay s inside the group · lead: squad leader (tougher) · hold: guards a radius around its post
//   role 'anchor' | 'flank' | 'rush' · digIn: 0..1 how often it plans behind cover
//   rally {at, signal}: below that armour share it sends `signal` and rushes · spotter: directs strikes
//   link: index of the relay this walker shields while it lives (src/enemies/turret.js linkTo)
//   ap: armour multiplier for this encounter (pacing) · sniper: long rifle, long tell · relay: index into arena.spawns.relay · calls: drone launches left

export const ENCOUNTERS = {
  // ------------------------------------------------------------------------------ ACT 1
  // Five walkers, four beats. CONTACT: two dug in behind the ore yard's blocks. SCOUTS: once they
  // fall, gnats come down on the player's head. FLANK: with the sky clear, a pair vaults off the silo roofs,
  // one pins, one rushes. LEADER: straight down between the blocks; at half armour he calls the battery and his last
  // gnats, and comes in: the act ends on that.
  mt_squad: {
    retry: { x: 0, z: -205, yaw: 0 },
    tokens: { mt: 2, drone: 2, turret: 2, dive: 1 },
    groups: [
      {
        id: 'contact', when: { t: 0 },
        sites: [[
          { type: 'mt', x: -5, z: -22, ap: 1.9, role: 'anchor', digIn: 0.85 },
          { type: 'mt', x: 30, z: -58, ap: 1.9, role: 'flank' }]],
      },
      {
        id: 'scouts', when: { after: 'contact', kills: 2, delay: 1.2, max: 40 },
        call: ['DRONES OVERHEAD', '上空にドローン'],
        sites: [
          [{ type: 'drone', x: -30, z: 6, y: 62, entry: 'dive' }, { type: 'drone', x: 38, z: -28, y: 58, entry: 'dive', delay: 0.5 },
            { type: 'drone', x: -52, z: 8, y: 70, entry: 'dive', delay: 1.0 }, { type: 'drone', x: 20, z: -90, y: 74, entry: 'dive', delay: 1.6 }],
          [{ type: 'drone', x: 20, z: -90, y: 62, entry: 'dive' }, { type: 'drone', x: 38, z: -28, y: 58, entry: 'dive', delay: 0.5 },
            { type: 'drone', x: -30, z: 6, y: 70, entry: 'dive', delay: 1.0 }, { type: 'drone', x: -52, z: 8, y: 74, entry: 'dive', delay: 1.6 }],
        ],
      },
      {
        id: 'silo_flank', when: { after: 'scouts', kills: 3, delay: 1.5, max: 22 },
        call: ['PICKETS ON THE FLANK', '側面に敵ピケット'],
        sites: [
          [{ type: 'mt', x: -128, z: -48, ap: 1.9, entry: 'vault', from: [-178, 18, -62], role: 'anchor', digIn: 0.85 },
            { type: 'mt', x: -126, z: -84, ap: 1.9, entry: 'vault', from: [-178, 18, -62], delay: 0.9, role: 'rush' }],
          [{ type: 'mt', x: 108, z: -52, ap: 1.9, entry: 'vault', from: [160, 10, -48], role: 'anchor', digIn: 0.85 },
            { type: 'mt', x: 104, z: -76, ap: 1.9, entry: 'vault', from: [160, 10, -48], delay: 0.9, role: 'rush' }],
        ],
      },
      {
        id: 'leader', when: { after: 'silo_flank', kills: 2, delay: 4, max: 60 },
        call: ['SQUAD LEADER INBOUND', '隊長機 接近'],
        sites: [
          [{ type: 'mt', x: -20, z: 60, entry: 'drop', lead: true, digIn: 0.6, rally: { at: 0.5, signal: 'leader:rally' } },
            { type: 'drone', x: 38, z: -28, y: 58, entry: 'dive', delay: 1.0 },
            { type: 'drone', x: -52, z: 8, y: 70, entry: 'dive', delay: 1.5 }],
          [{ type: 'mt', x: 0, z: -60, entry: 'drop', lead: true, digIn: 0.6, rally: { at: 0.5, signal: 'leader:rally' } },
            { type: 'drone', x: 38, z: -28, y: 62, entry: 'dive', delay: 1.0 },
            { type: 'drone', x: 20, z: -90, y: 70, entry: 'dive', delay: 1.5 }],
        ],
      },
      {
        id: 'last_stand', when: { signal: 'leader:rally', delay: 0.3 },
        call: ['LEADER CALLING THE BATTERY', '隊長機が砲撃を要請'],
        strikes: { salvo: { n: 6, every: 0.85, spread: 14 } },
        sites: [[
          { type: 'drone', x: -30, z: 6, y: 66, entry: 'dive', delay: 0.4 },
          { type: 'drone', x: 20, z: -90, y: 72, entry: 'dive', delay: 1.0 }]],
      },
    ],
  },

  // ------------------------------------------------------------------------------ ACT 2
  // Three relays, three problems, in any order.
  //   WEST (0)   THE SPOTTER: a marksman on the depot roof directs mortar fire. Climb or outrange him,
  //              and the shells stop.
  //   EAST (1)   THE BARRIER: the generator is shielded by a beam from a leader on a short leash. Break
  //              into his ring and kill him at arm's length, then the relay is soft.
  //   NORTH (2)  THE HIVE: no walkers. The mast throws gnats until it falls: be fast.
  // Every relay that falls darkens a sector and brings a counter-attack.
  relays: {
    retry: { x: 0, z: -60, yaw: 0 },
    tokens: { mt: 2, drone: 2, turret: 2, dive: 1, sniper: 1 },
    groups: [
      {
        id: 'relays', when: { t: 1 },
        sites: [[
          { type: 'turret', relay: 0, ap: 3.2, calls: 0 },
          { type: 'turret', relay: 1, ap: 2.6, calls: 0 },
          { type: 'turret', relay: 2, ap: 3.8, calls: 2, callIn: 7 }]],
      },
      {
        id: 'west_overwatch', when: { t: 1 },
        sites: [[
          { type: 'mt', x: -33, z: 109, y: 14, sniper: true, spotter: true, hold: 5 },
          { type: 'mt', x: -122, z: 112, digIn: 0.7 }]],
      },
      {
        id: 'east_guard', when: { t: 1 },
        sites: [[{ type: 'mt', x: 158, z: -92, lead: true, ap: 0.6, hold: 26, link: 1 }]],
      },
      {
        id: 'west_battery', when: { near: 0, r: 130 },
        call: ['SPOTTER ON THE DEPOT ROOF', '倉庫屋上に観測機'],
        strikes: { every: 8.5, first: 1.5, range: 260, salvo: { n: 3, every: 0.9, spread: 11 } },
        sites: [[]],
      },
      {
        id: 'north_hive', when: { near: 2, r: 125 },
        call: ['DRONE HIVE ACTIVE', 'ドローンの巣が起動'],
        sites: [[
          { type: 'drone', entry: 'relay', relay: 2 },
          { type: 'drone', entry: 'relay', relay: 2, delay: 0.35 },
          { type: 'drone', entry: 'relay', relay: 2, delay: 0.7 }]],
      },
      {
        id: 'counter_1', when: { relaysDown: 1, delay: 3 },
        call: ['ENEMY REINFORCEMENTS', '敵増援'],
        sites: [
          [{ type: 'mt', x: -20, z: 60, entry: 'drop' }, { type: 'mt', x: 2, z: 66, entry: 'drop', delay: 0.6 }],
          [{ type: 'mt', x: 92, z: 108, entry: 'drop' }, { type: 'mt', x: 100, z: 86, entry: 'drop', delay: 0.6 }],
          [{ type: 'mt', x: 100, z: -60, entry: 'drop' }, { type: 'mt', x: 90, z: -20, entry: 'drop', delay: 0.6 }],
        ],
      },
      {
        id: 'counter_2', when: { relaysDown: 2, delay: 3 },
        call: ['ENEMY REINFORCEMENTS', '敵増援'],
        sites: [
          [{ type: 'mt', x: -128, z: -48, entry: 'vault', from: [-178, 18, -62] },
            { type: 'mt', x: -126, z: -84, entry: 'vault', from: [-178, 18, -62], delay: 0.8 },
            { type: 'drone', x: -112, z: 60, y: 66, entry: 'dive', delay: 1.4 }],
          [{ type: 'mt', x: 60, z: 172, entry: 'drop' }, { type: 'mt', x: 84, z: 186, entry: 'drop', delay: 0.6 },
            { type: 'drone', x: 70, z: 140, y: 66, entry: 'dive', delay: 1.4 }],
          [{ type: 'mt', x: 100, z: -60, entry: 'drop' }, { type: 'mt', x: 90, z: -20, entry: 'drop', delay: 0.6 },
            { type: 'drone', x: 38, z: -28, y: 66, entry: 'dive', delay: 1.4 }],
        ],
      },
    ],
  },

  // ------------------------------------------------------------------------------ ACT 3
  // The lights are out and everything on the grid drops. Seven quiet seconds, a supply pod, then the
  // siege walker. Its escorts are light and few: they flush the player out of cover, nothing more.
  // Its armour is HEAVY_STATS.ap (src/enemies/heavy.js), nothing here changes it.
  heavy: {
    retry: { x: -20, z: -60, yaw: 0 },
    tokens: { mt: 1, drone: 1, turret: 2, dive: 1, sniper: 1 },
    standDown: true, supply: 3,
    groups: [
      {
        id: 'bulwark', when: { t: 7 },
        call: ['WARNING: SIEGE CLASS HV-9', '警告：攻城型HV-9'],
        sites: [
          [{ type: 'heavy', x: -20, z: 62 }],
          [{ type: 'heavy', x: 75, z: -15 }],
          [{ type: 'heavy', x: 0, z: -60 }],
          [{ type: 'heavy', x: -50, z: 210 }],
        ],
      },
      {
        id: 'escort', when: { t: 36 },
        call: ['ESCORT WALKER', '護衛ピケット'],
        sites: [
          [{ type: 'mt', x: -128, z: -48, ap: 0.8, entry: 'vault', from: [-178, 18, -62], digIn: 0.7 }],
          [{ type: 'mt', x: 92, z: 108, ap: 0.8, entry: 'drop', digIn: 0.7 }],
          [{ type: 'mt', x: 100, z: -60, ap: 0.8, entry: 'drop', digIn: 0.7 }],
        ],
      },
      {
        id: 'escort_2', when: { after: 'escort', kills: 1, delay: 20 },
        sites: [
          [{ type: 'mt', x: 92, z: 108, ap: 0.8, entry: 'drop', digIn: 0.7 }],
          [{ type: 'mt', x: 100, z: -60, ap: 0.8, entry: 'drop', digIn: 0.7 }],
          [{ type: 'mt', x: -126, z: -84, ap: 0.8, entry: 'vault', from: [-178, 18, -62], digIn: 0.7 }],
        ],
      },
      {
        id: 'gnats', when: { signal: 'heavy:phase', delay: 9 },
        sites: [[
          { type: 'drone', x: -30, z: 6, y: 64, entry: 'dive' },
          { type: 'drone', x: 38, z: -28, y: 70, entry: 'dive', delay: 0.5 }]],
      },
    ],
  },

  // ------------------------------------------------------------------------------ ACT 4
  // Nine seconds to breathe: the furnace is tapped, a pod comes down, nobody shoots. Then a duel, with
  // nobody else on the pier but the ground itself (src/world/hazards.js).
  boss: {
    retry: { x: 0, z: -60, yaw: 0 },
    tokens: { mt: 2, drone: 2, turret: 2, dive: 1, sniper: 1 },
    standDown: true, supply: 2,
    groups: [
      { id: 'cinderhound', when: { t: 9 }, call: ['WARNING: RIVAL RIG INBOUND', '警告：敵リグ接近'], sites: [[{ type: 'boss' }]] },
    ],
  },
};

/** Fair distance band for an arriving group (m from the player to the centre of the site). */
export const SITE_BAND = { min: 60, max: 185, ideal: 110 };

/**
 * Pick the arrival site: the first one in the table inside SITE_BAND (the table order is the
 * authored preference); when none qualifies, the one closest to the ideal distance.
 */
export function pickSite(sites, px, pz, band = SITE_BAND) {
  let best = 0, bestErr = Infinity;
  for (let i = 0; i < sites.length; i++) {
    let sx = 0, sz = 0, n = 0;
    for (const u of sites[i]) if (u.x !== undefined) { sx += u.x; sz += u.z; n++; }
    if (!n) return i;
    const d = Math.hypot(sx / n - px, sz / n - pz);
    if (d >= band.min && d <= band.max) return i;
    const err = Math.abs(d - band.ideal);
    if (err < bestErr) { bestErr = err; best = i; }
  }
  return best;
}

/** Runs one act's groups. The mission feeds it time, kills and distances; it says what is due. */
export class EncounterDirector {
  constructor(table = ENCOUNTERS) {
    this.table = table;
    this.act = null; this.id = null; this.groups = []; this.running = false;
    this.t = 0; this.relaysDown = 0;
    this.fired = []; this.firedAt = []; this.armed = []; this.kills = []; this.signals = {};
  }

  start(id) {
    const act = this.table[id] || null;
    this.act = act; this.id = id; this.groups = act ? act.groups : []; this.running = !!act;
    this.t = 0; this.relaysDown = 0; this.signals = {};
    const n = this.groups.length;
    this.fired = new Array(n).fill(false); this.firedAt = new Array(n).fill(0);
    this.armed = new Array(n).fill(-1);      // time at which the condition became true
    this.kills = new Array(n).fill(0);
  }
  /** Nothing more arrives (staged shots, mission over). */
  stop() { this.running = false; }

  tick(dt) { if (this.running) this.t += dt; }
  onKill(groupIndex) { if (groupIndex >= 0 && groupIndex < this.kills.length) this.kills[groupIndex]++; }
  onRelayDown() { this.relaysDown++; }
  signal(name) { this.signals[name] = true; }
  /** Units of the act that have not arrived yet? */
  get pending() { return this.running && this.fired.some((f) => !f); }

  _met(w, relayDist) {
    if (w.t !== undefined) return this.t >= w.t;
    if (w.after !== undefined) {
      const k = this.groups.findIndex((g) => g.id === w.after);
      if (k < 0 || !this.fired[k]) return false;
      return this.kills[k] >= w.kills || (w.max !== undefined && this.t - this.firedAt[k] >= w.max);
    }
    if (w.relaysDown !== undefined) return this.relaysDown >= w.relaysDown;
    if (w.near !== undefined) return !!relayDist && relayDist[w.near] <= w.r;
    if (w.signal !== undefined) return !!this.signals[w.signal];
    return false;
  }

  /**
   * Index of the next group that is due, or -1. Call until it returns -1.
   * `relayDist` = player distance per relay (0 for one under fire, Infinity for a dead one).
   */
  poll(relayDist = null) {
    if (!this.running) return -1;
    for (let i = 0; i < this.groups.length; i++) {
      if (this.fired[i]) continue;
      const w = this.groups[i].when;
      if (this.armed[i] < 0) { if (!this._met(w, relayDist)) continue; this.armed[i] = this.t; }
      if (this.t - this.armed[i] + 1e-9 < (w.delay || 0)) continue;
      this.fired[i] = true; this.firedAt[i] = this.t;
      return i;
    }
    return -1;
  }
}
