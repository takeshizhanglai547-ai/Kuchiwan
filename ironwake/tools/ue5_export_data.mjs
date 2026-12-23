// tools/ue5_export_data.mjs - game data for the Unreal pack, read from the REAL source modules.
//
//   node tools/ue5_export_data.mjs            writes ue5/data/*.json and *.csv
//   node tools/ue5_export_data.mjs --check    writes nothing; exit 1 when ue5/data is out of date
//
// Nothing is typed in by hand: modules are imported; constants a module does not export are cut out of its
// source text and evaluated (constFrom). Every CSV starts with a "Name" column (Unreal DataTable row name).
// Units: Unreal values end in _cm, _cms (cm/s), _deg, _lux, _ev100; every other number is the game's own
// (metres, metres per second, seconds). Axes: game (x, y up, z) m -> Unreal (x, z, y) x 100 cm.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'ue5/data');
const src = (f) => import(path.join(ROOT, 'src', f));
const text = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');

/** Value of a top-level `const NAME = <literal>;` that the module does not export. */
function constFrom(file, name, scope = {}) {
  const s = text(file), at = s.search(new RegExp(`^(export )?const ${name} = `, 'm'));
  if (at < 0) throw new Error(`${file}: const ${name} not found`);
  let i = s.indexOf('=', at) + 1; const from = i;
  for (let depth = 0, q = ''; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '/' && s[i + 1] === '/') { i = s.indexOf('\n', i); continue; }
    if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if ('({['.includes(c)) depth++; else if (')}]'.includes(c)) depth--;
    else if (c === ';' && !depth) break;
  }
  return Function(...Object.keys(scope), `"use strict"; return (${s.slice(from, i)});`)(...Object.values(scope));
}

const [{ MOODS }, { ATMOS }, ML, ENC, DIF, SUP, W, AI, HV, BO, MT, DR, TU, HZ, PL, DMG, TUNE, SFXT, MIX, ENGINE, AUD, SCORE, VO, RAD, INPUT, ENEM] = await Promise.all([
  'render/moods.js', 'render/atmosphere.js', 'game/missionLogic.js', 'game/encounters.js', 'game/difficulty.js', 'game/supply.js',
  'weapons/weapons.js', 'enemies/ai.js', 'enemies/heavy.js', 'enemies/boss.js', 'enemies/mt.js', 'enemies/drone.js', 'enemies/turret.js',
  'world/hazards.js', 'player/player.js', 'game/damage.js', 'player/tuning.js', 'audio/sfx_table.js', 'audio/sfx_mix.js', 'audio/engine.js',
  'audio/audio.js', 'audio/score.js', 'audio/vo_table.js', 'ui/radio.js', 'core/input.js', 'enemies/enemies.js'].map(src));
await src('game/spawner.js');       // registers the marksman rifle in WEAPONS
const cues = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/audio/score/cues.json'), 'utf8'));
const TOKENS = constFrom('enemies/enemies.js', 'TOKENS');
const S = {
  LEAD: constFrom('game/spawner.js', 'LEAD'), SNIPER: constFrom('game/spawner.js', 'SNIPER'), DROP: constFrom('game/spawner.js', 'DROP'),
  SNIPER_FC: constFrom('game/spawner.js', 'SNIPER_FC', { MT_AI: MT.MT_AI }),
  ACT_FX: constFrom('game/mission.js', 'ACT_FX'), RETRY: constFrom('game/mission.js', 'RETRY'), LOW_AMMO: constFrom('game/mission.js', 'LOW_AMMO'),
  OUTRO: constFrom('game/mission.js', 'OUTRO_DELAY'), TITLE_AT: constFrom('game/mission.js', 'ACT_TITLE_AT'),
  ACT_HIT: constFrom('audio/audio.js', 'ACT_HIT'), HEAVY_HIT: constFrom('audio/audio.js', 'HEAVY_HIT'),
};
const jpWrap = (x) => x;
const INTEL = { en: constFrom('ui/menus.js', 'INTEL_EN', { jpWrap }), jp: constFrom('ui/menus.js', 'INTEL_JP', { jpWrap }) };

// ---------------------------------------------------------------------------- helpers
const r = (v, n = 5) => (Number.isFinite(v) ? Number(v.toFixed(n)) : v);
const cm = (v) => r(v * 100, 2);
const ue = (x, y, z) => [cm(x), cm(z), cm(y)];
const lin = (hex) => {
  const c = parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((s) => { const v = ((c >> s) & 255) / 255; return r(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); });
};
/** JSON-safe copy: Infinity -> "infinite", functions and DOM-free leftovers dropped. */
function plain(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? r(v, 6) : 'infinite';
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) if (typeof v[k] !== 'function' && v[k] !== undefined) o[k] = plain(v[k]); return o; }
  return v;
}
const files = {}, tables = {};
const json = (name, note, data) => { files[`${name}.json`] = JSON.stringify({ _note: note, ...data }, null, 1) + '\n'; };
function csv(name, rows) {
  const cols = [...new Set(rows.flatMap(Object.keys))];
  const cell = (v) => { v = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  if (cols[0] !== 'Name') throw new Error(`${name}: the first column must be Name`);
  if (new Set(rows.map((x) => x.Name)).size !== rows.length) throw new Error(`${name}: duplicate row names`);
  tables[name] = rows;
  files[`${name}.csv`] = [cols.join(','), ...rows.map((x) => cols.map((c) => cell(x[c])).join(','))].join('\n') + '\n';
}

// ---------------------------------------------------------------------------- moods
// Fog. Game optical depth per metre at height y (m): b(y) = d0 ((1-h) e^(-k1 y) + h e^(-k2 y)).
// Unreal ExponentialHeightFog: extinction per cm = (FogDensity/1000) 2^(-(FogHeightFalloff/1000) z_cm), and the
// integral uses exp2, so transmittance = 2^(-integral). Equating (1/ln2 = 1.442695):
//   FogDensity       = d0 x 1000/100 x 1.442695 = 14.42695 d0
//   FogHeightFalloff = k  x 1000/100 x 1.442695 = 14.42695 k        (k in 1/m)
const FOG_K = 10 / Math.LN2;
const az = (ATMOS.sun.azimuthDeg * Math.PI) / 180, el = (ATMOS.sun.elevationDeg * Math.PI) / 180;
const toSun = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];     // game axes
const sunYaw = (Math.atan2(-toSun[2], -toSun[0]) * 180) / Math.PI;                             // Unreal: light travels away from the sun
const ACT_OF = Object.fromEntries(ML.STAGES.map((s, i) => [s.mood, { act: i + 1, id: s.id }]));
const mood = (name, m) => {
  const scale = (ev) => m.exposure * 2 ** ev;
  const ev100 = (ev) => r(-Math.log2(scale(ev)), 3);
  const irr = lin(m.hemiSky).map((c) => r(c * m.hemiI));
  return {
    act: ACT_OF[name].act, stage: ACT_OF[name].id,
    unreal: {
      sun: { rotation_deg: { roll: 0, pitch: -ATMOS.sun.elevationDeg, yaw: r(sunYaw, 3) }, intensity_lux: m.sunI, color_linear: lin(m.sun), shadow_amount: m.shadow },
      sky_dome: { zenith: lin(m.zenith), mid: lin(m.mid), horizon: lin(m.horizon), horizon_sun: lin(m.horizonSun), ground: lin(m.ground),
        cloud_dark: lin(m.cloudDark), cloud_lit: lin(m.cloudLit), cloud_cover: m.cover, sun_disc: lin(m.disc), sun_disc_intensity: m.discI, stars: m.stars },
      sky_light: { real_time_capture: true, intensity_scale: r(m.envI * ATMOS.envIntensity, 4), lower_hemisphere_linear: lin(m.hemiGround).map((c) => r((c * m.hemiI) / Math.PI)),
        extra_fill_irradiance_linear: irr, extra_fill_note: 'the game adds this flat sky irradiance on top of the captured sky; raise intensity_scale until shadow sides match' },
      height_fog: {
        fog_density: r(m.fogDensity * (1 - m.fogHigh) * FOG_K), fog_height_falloff: r(m.fogFalloff * FOG_K),
        second_fog_density: r(m.fogDensity * m.fogHigh * FOG_K), second_fog_height_falloff: r(ATMOS.fog.highFalloff * FOG_K), second_fog_height_offset_cm: 0,
        fog_max_opacity: m.fogCap, start_distance_cm: cm(ATMOS.fog.start), actor_z_cm: 0,
        inscattering_near_linear: lin(m.fogNear), inscattering_far_linear: lin(m.fogFar), inscattering_away_from_sun_linear: lin(m.fogCool),
        directional_inscattering_linear: lin(m.scatter), directional_inscattering_intensity: m.scatterI,
        directional_inscattering_exponent: 8, directional_inscattering_start_cm: 5000,
      },
      exposure: { fixed_ev100: ev100(0), darkest_scene_ev100: ev100(m.aeUp), brightest_scene_ev100: ev100(-m.aeDown), linear_scale: m.exposure },
      bloom: { threshold: m.bloomT, intensity: m.bloomI },
      grade: { contrast: m.contrast, saturation: m.sat, gain_linear: lin(m.gain), gain_amount: m.gainAmt, shadow_tint_linear: lin(m.shadowTint), shadow_amount: m.shadowAmt, vignette: m.vignette },
      weather: { wind_cms: [cm(m.windX), cm(m.windZ), 0], ash_amount: m.flakes, ash_fall_scale: m.fall, rain_streak: m.streak, ember: m.ember, wetness: m.wet, lightning: !!m.lightning },
      port_lamps: { color_linear: lin(m.sceneLight), scale: m.sceneLightI },
    },
    game: plain(m),
  };
};
const moods = Object.fromEntries(Object.entries(MOODS).map(([n, m]) => [n, mood(n, m)]));
json('moods', 'Four looks, one per act. "unreal" is ready to apply (see conversion); "game" is the untouched source table (src/render/moods.js).', {
  conversion: {
    sun: 'Direction is the same in all four moods. 1 unit of game light = 1 lux: both engines compute albedo/pi x E x cos.',
    fog: 'FogDensity = 14.42695 x (extinction per metre); FogHeightFalloff = 14.42695 x (1 / falloff height in metres). Two layers, exact for constant albedo; the game also varies density with direction and noise, which Unreal does not.',
    exposure: 'EV100 = -log2(linear scale), for the UE5 default r.EyeAdaptation.LensAttenuation = 0.78 (a project set to 0.65 needs 0.263 less) and with Extend Default Luminance Range ON. The game adapts between darkest_scene and brightest_scene; fixed_ev100 is the middle.',
    tonemapper: 'The game uses AgX with its own grade, Unreal its filmic curve: the same numbers will NOT look identical. Adjust by eye against the web version.',
    not_exact: ['directional_inscattering_exponent and start', 'sky_light.intensity_scale', 'bloom', 'grade'],
    colors: 'linear RGB 0..1 (converted from the sRGB hex values in "game")',
  },
  moods,
});
csv('DT_Moods', Object.entries(moods).map(([n, m]) => {
  const u = m.unreal, f = u.height_fog;
  return { Name: n, Act: m.act, SunLux: u.sun.intensity_lux, SunR: u.sun.color_linear[0], SunG: u.sun.color_linear[1], SunB: u.sun.color_linear[2], SunPitch: u.sun.rotation_deg.pitch, SunYaw: u.sun.rotation_deg.yaw,
    FogDensity: f.fog_density, FogHeightFalloff: f.fog_height_falloff, FogDensity2: f.second_fog_density, FogHeightFalloff2: f.second_fog_height_falloff, FogMaxOpacity: f.fog_max_opacity,
    FogR: f.inscattering_far_linear[0], FogG: f.inscattering_far_linear[1], FogB: f.inscattering_far_linear[2], ExposureEV100: u.exposure.fixed_ev100, BloomThreshold: u.bloom.threshold, BloomIntensity: u.bloom.intensity,
    WindX: u.weather.wind_cms[0], WindY: u.weather.wind_cms[1], Wetness: u.weather.wetness, Lightning: u.weather.lightning };
}));

// ---------------------------------------------------------------------------- mission
const layout = JSON.parse(fs.readFileSync(path.join(ROOT, 'ue5/assets/Arena/arena_layout.json'), 'utf8'));
const relay = Object.fromEntries(layout.markers.filter((m) => m.name.startsWith('OBJ_relay')).map((m) => [Number(m.name.split('_')[2]) - 1, m.loc]));
const acts = ML.STAGES.map((s, i) => {
  const e = ENC.ENCOUNTERS[s.id], f = S.ACT_FX[s.id];
  const { act: card, actJp: cardJp, ...rest } = plain(s);
  return { act: i + 1, card, cardJp, ...rest, music: SCORE.CUE_OF[s.id], mood_crossfade_s: f.mood, slag_level: f.slag, port_dark: f.dark, radio_on_start: f.cues.map(([t, key]) => ({ t, key })),
    lightning: plain(f.lightning || []), attack_tokens: e.tokens, earlier_enemies_power_down: !!e.standDown, supply_pod: e.supply === undefined ? null : e.supply,
    retry: { location_cm: ue(e.retry.x, 0, e.retry.z), yaw_ue_deg: r(90 - (e.retry.yaw * 180) / Math.PI, 2) } };
});
const spawns = [];
const groups = ML.STAGES.flatMap((s, i) => ENC.ENCOUNTERS[s.id].groups.map((g) => {
  g.sites.forEach((site, si) => site.forEach((u, ui) => {
    const lead = u.lead ? S.LEAD.ap : 1, snip = u.sniper ? S.SNIPER.ap : 1;
    const at = u.x !== undefined ? ue(u.x, u.y || 0, u.z) : u.relay !== undefined ? relay[u.relay] : null;
    const base = { mt: MT.MT_STATS, drone: DR.DRONE_STATS, turret: TU.TURRET_STATS, heavy: HV.HEAVY_STATS, boss: BO.BOSS_STATS }[u.type];
    const ap = base.apMax ?? base.ap;
    spawns.push({ Name: `${s.id}_${g.id}_${si + 1}_${ui + 1}`, Act: i + 1, Group: g.id, Site: si + 1, Enemy: u.type, X_cm: at ? r(at[0], 1) : '', Y_cm: at ? r(at[1], 1) : '', Z_cm: at ? r(at[2], 1) : '',
      PlaceAt: u.type === 'boss' ? 'one of SPAWN_boss_1..6' : u.relay !== undefined ? `OBJ_relay_${u.relay + 1}` : '', Entry: u.entry || 'ground', FromX_cm: u.from ? cm(u.from[0]) : '', FromY_cm: u.from ? cm(u.from[2]) : '', FromZ_cm: u.from ? cm(u.from[1]) : '',
      DelayS: u.delay || 0, ApScale: r((u.ap || 1) * lead * snip, 4), ApNormal: Math.round(ap * (u.ap || 1) * lead * snip), Role: u.role || '', Leader: !!u.lead, Sniper: !!u.sniper, Spotter: !!u.spotter, HoldRadius_cm: u.hold ? cm(u.hold) : '',
      LinkedRelay: u.link === undefined ? '' : u.link + 1, RallyAtApFraction: u.rally ? u.rally.at : '' });
  }));
  return { act: i + 1, id: g.id, when: plain(g.when), callout: g.call ? { en: g.call[0], jp: g.call[1] } : null, mortar: plain(g.strikes || null), sites: g.sites.length };
}));
json('mission', 'Four-act mission: goals, timing, waves. Spawn rows are in DT_Spawns.csv. A group appears when "when" is met; ONE of its sites is used.', {
  how_to_read_when: { t: 'seconds after the act starts', after: 'needs that group: `kills` of it dead, then `delay` s; `max` = latest, seconds after that group appeared', near: 'player within r metres of relay number near+1', relaysDown: 'that many relays destroyed', signal: 'named event (leader:rally = squad leader at 50 % AP; heavy:phase = BULWARK phase change)' },
  site_choice: { band_m: plain(ENC.SITE_BAND), note: 'the first site of the list whose distance to the player lies in the band is used; if none does, the one closest to `ideal` (pickSite in src/game/encounters.js)' },
  mission: { time_limit_s: ML.TIME_LIMIT, par_time_s: ML.PAR_TIME, first_act_title_at_s: S.TITLE_AT, results_after_s: S.OUTRO },
  acts, groups,
  special_units: { leader: S.LEAD, sniper: S.SNIPER, sniper_fire_control: plain(S.SNIPER_FC), drop_entry: S.DROP },
  retry: { minimum_ap_fraction: S.RETRY.ap, repair_kits: S.RETRY.kits, best_rank: ML.CHECKPOINT_RANK_CAP },
  supply_pod: { ...plain(SUP.SUPPLY), low_ammo_call: S.LOW_AMMO },
  rank: { table: ML.RANK_TABLE.map(([rank, min]) => ({ rank, min_score: min })), payout: plain(ML.PAYOUT), formula: 'computeRank / computePayout in src/game/missionLogic.js; sample values below (no repair kit used)',
    samples: [[300, 0], [420, 3000], [420, 10000], [700, 10000], [1200, 20000]].map(([time, damage]) => { try { return { time_s: time, damage_taken: damage, result: plain(ML.computeRank({ time, damageTaken: damage, kitsUsed: 0, apMax: PL.PLAYER_STATS.apMax ?? PL.PLAYER_STATS.ap })) }; } catch (e) { return { error: String(e.message) }; } }) },
  markers: Object.fromEntries(layout.markers.map((m) => [m.name, m.loc])),
});
csv('DT_Spawns', spawns);
csv('DT_Acts', acts.map((a) => ({ Name: a.id, Act: a.act, Title: a.card, TitleJp: a.cardJp, Mood: a.mood, Music: a.music, Target: a.target, Count: a.count, Objective: a.objective, ObjectiveJp: a.objectiveJp,
  MoodCrossfadeS: a.mood_crossfade_s, SlagLevel: a.slag_level, PortDark: a.port_dark, PowerDownOldEnemies: a.earlier_enemies_power_down, SupplyPod: a.supply_pod ?? '', RetryX_cm: a.retry.location_cm[0], RetryY_cm: a.retry.location_cm[1], RetryYaw: a.retry.yaw_ue_deg })));
csv('DT_Difficulty', DIF.DIFFICULTIES.map((d) => { const x = DIF.DIFFICULTY[d]; return { Name: d, Label: x.label, LabelJp: x.labelJp, EnemyDamageScale: x.damage, EnemyApScale: x.ap, ExtraAttackers: x.tokens, Default: d === DIF.DEFAULT_DIFFICULTY }; }));

// ---------------------------------------------------------------------------- combat
const all = { ...W.WEAPONS, ...AI.ENEMY_WEAPONS };
const users = { player: Object.values(W.PLAYER_LOADOUT), boss: Object.values(BO.CINDERHOUND_LOADOUT) };
for (const [k, f] of [['mt', 'enemies/mt.js'], ['drone', 'enemies/drone.js'], ['turret', 'enemies/turret.js'], ['heavy', 'enemies/heavy.js'], ['sniper', 'game/spawner.js']]) {
  const t = text(f);
  users[k] = Object.keys(all).filter((id) => t.includes(`'${id}'`));     // enemies name their weapon in their own file
}
csv('DT_Weapons', Object.entries(all).map(([key, w]) => ({
  Name: key, DisplayName: w.name, UsedBy: Object.keys(users).filter((k) => users[k].includes(key)).join('+') || 'none (old or fallback entry)', Type: w.type, Damage: w.damage, Impact: w.impact, DirectHitScale: w.directHitMul ?? DMG.DAMAGE.directHitMul ?? '',
  Speed_cms: w.speed ? cm(w.speed) : '', MaxSpeed_cms: w.maxSpeed ? cm(w.maxSpeed) : '', Accel_cms2: w.accel ? cm(w.accel) : '', Range_cm: w.range ? cm(w.range) : '', SpreadDeg: w.spread ?? '', FireIntervalS: w.fireInterval ?? '', Burst: w.burst ?? '', BurstIntervalS: w.burstInterval ?? '',
  MagSize: w.magSize ?? '', Ammo: Number.isFinite(w.ammo) ? w.ammo : w.ammo === Infinity ? -1 : '', ReloadS: w.reloadTime ?? w.cooldown ?? '', SplashRadius_cm: w.splashRadius ? cm(w.splashRadius) : '', SplashScale: w.splashMul ?? '', Count: w.count ?? '',
  TurnRateRad: w.turnRate ?? '', HomingDelayS: w.homingDelay ?? '', LifeS: w.life ?? '', Reach_cm: w.reach ? cm(w.reach) : '', ArcDeg: w.arcDeg ?? '', LungeRange_cm: w.lungeRange ? cm(w.lungeRange) : '', LungeS: w.lungeTime ?? '', WindupS: w.windup ?? '', Sound: w.sound || '',
})));
const mainAp = (s) => s.apMax ?? s.ap;
csv('DT_Units', [['player', 'RIG-07 IRONWAKE', PL.PLAYER_STATS, 'SM_mech_player'], ['mt', 'PK-2 PICKET', MT.MT_STATS, 'SM_enemy_mt'], ['drone', 'GNAT', DR.DRONE_STATS, 'SM_enemy_drone'], ['turret', 'RELAY GENERATOR', TU.TURRET_STATS, 'SM_enemy_relay'],
  ['heavy', 'HV-9 BULWARK', HV.HEAVY_STATS, 'SM_enemy_heavy'], ['boss', 'GC-X1 CINDERHOUND', BO.BOSS_STATS, 'SM_mech_boss']].map(([k, name, s, mesh]) => ({ Name: k, DisplayName: name, AP: mainAp(s), Stats: plain(s), Mesh: mesh })));
json('combat', 'Raw combat tables of the game (metres, seconds, radians unless a key says Deg). "infinite" = no limit. DT_Weapons.csv / DT_Units.csv hold the common columns in Unreal units.', {
  damage_rules: plain(DMG.DAMAGE), default_acs: plain(DMG.DEFAULT_ACS), attack_tokens_default: plain(TOKENS), difficulty: plain(DIF.DIFFICULTY),
  player: { stats: plain(PL.PLAYER_STATS), loadout: plain(W.PLAYER_LOADOUT), movement: plain(TUNE.MOVE), aim: plain(TUNE.AIM), camera: plain(TUNE.CAMERA), keys: plain(INPUT.DEFAULT_BINDINGS), gamepad: plain(INPUT.PAD_BINDINGS) },
  picket: { stats: plain(MT.MT_STATS), ai: plain(MT.MT_AI) }, gnat: { stats: plain(DR.DRONE_STATS), ai: plain(DR.DRONE_AI) },
  relay: { stats: plain(TU.TURRET_STATS), ai: plain(TU.RELAY_AI), power_link: plain(TU.LINK) }, bulwark: { stats: plain(HV.HEAVY_STATS), ai: plain(HV.HEAVY_AI), shortest_warning_s: plain(HV.TELL_MIN) },
  cinderhound: { stats: plain(BO.BOSS_STATS), movement: plain(BO.BOSS_MOVE), movement_phase2: plain(BO.BOSS_MOVE_P2), loadout: plain(BO.CINDERHOUND_LOADOUT), ai: plain(BO.BOSS_AI) },
  slag_vents: plain(HZ.HAZARD), warning_sounds: plain(AI.TELL_SFX), weapons: plain(all),
});

// ---------------------------------------------------------------------------- audio
const cue = Object.entries(cues.cues || cues).filter(([, c]) => c && c.seconds);
const RATE = 48000;
const music = cue.map(([id, c]) => {
  const bar = (60 / c.bpm) * (c.beatsPerBar || 4);
  return { Name: id, Title: c.title, Full: `S_MUS_${id}_Full`, Calm: c.calmLufs !== undefined && c.calmLufs !== null ? `S_MUS_${id}_Calm` : '', Bpm: c.bpm, BeatsPerBar: c.beatsPerBar || 4, Bars: c.bars, BarSeconds: r(bar, 6), Key: c.key, Loop: !!c.loop,
    LoopStartSample: 0, LoopEndSample: c.samples, SampleRate: RATE, Seconds: r(c.samples / RATE, 6), LoudnessLufs: c.lufs, CalmLufs: c.calmLufs ?? '',
    Sections: (c.sections || []).map((s) => ({ name: s.name, bar: s.bar, second: r(s.bar * bar, 4) })) };
});
csv('DT_MusicCues', music);
json('music', 'Every WAV holds exactly one loop: loop from sample 0 to loop_end (= file length). Full and Calm of a cue are the same length and tempo: start both together and only move their volumes.', {
  rules: { act_to_cue: plain(SCORE.CUE_OF), act_card_hit: S.ACT_HIT, bulwark_music_downbeat_after_intro_s: S.HEAVY_HIT, boss_music: 'act4 enters section 3 on the hit of boss_stinger (0.85 s); boss2 replaces act4 when CINDERHOUND falls below its phase threshold', score_settings: plain(SCORE.SCORE), mixer: plain(ENGINE.MIXER), ambience_per_mood: plain(MIX.MOOD_AMB) },
  cues: music,
});
// call sites: every place in the source that names the id as a string
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const code = walk(path.join(ROOT, 'src')).filter((f) => !/audio\/(sfx|sfx_table|sfx_mix|beds|dsp|score)\.js$|scenes\//.test(f)).map((f) => [path.relative(ROOT, f), fs.readFileSync(f, 'utf8').split('\n')]);
const usedIn = (id) => { const re = new RegExp(`['"]${id}['"]`), hit = []; for (const [f, L] of code) L.forEach((l, i) => { if (re.test(l)) hit.push(`${f}:${i + 1}`); }); return hit.slice(0, 6); };
const wav = (id, n) => Array.from({ length: n }, (_, i) => `S_SFX_${id}_${String(i + 1).padStart(2, '0')}`);
const sounds = Object.entries(SFXT.SFX_TABLE).map(([id, t]) => {
  const m = MIX.metaOf(id) || {};
  return { Name: id, Waves: wav(id, t.n), Loop: !!t.loop, Seconds: t.dur, Channels: t.ch, Bus: m.bus || 'sfx', Volume: r(MIX.sampleGain(id), 3), Spatial: !!m.ref, FullVolumeRadius_cm: m.ref ? cm(m.ref) : '', Priority: m.prio ?? '', MaxVoices: m.max ?? '', MinGapS: m.gap ?? '',
    PitchVarCents: m.pv ?? 0, VolumeVarDb: m.vv ?? 0, Duck: m.duck || '', UsedIn: usedIn(id) };
});
csv('DT_SoundEvents', sounds);
const radio = [...Object.entries(RAD.RADIO), ['brief', { en: INTEL.en, jp: INTEL.jp, hold: r(VO.VO_TABLE.brief ? VO.VO_TABLE.brief.dur + 0.6 : 20, 2) }]].map(([key, l]) => ({ Name: key, Wave: VO.VO_TABLE[key] ? `S_VO_${key}` : '', Seconds: VO.VO_TABLE[key]?.dur ?? '', HoldS: l.hold, SpeakerEn: RAD.SPEAKER.en, SpeakerJp: RAD.SPEAKER.jp, TextEn: l.en, TextJp: l.jp }));
csv('DT_RadioLines', radio);
json('sounds', 'Sound events, radio lines, mixer and timing rules. Volume is a linear gain on top of the bus level. Falloff in the game: gain = R / max(R, distance), R = FullVolumeRadius.', {
  bus_volume: plain(ENGINE.MIXER.bus), mixer: plain(ENGINE.MIXER), timing: plain(AUD.AUDIO_GAME),
  radio_when: { start: '0.8 s after launch', mt_half: '3 PICKETs destroyed', relay_first: 'first relay destroyed', relay_last: 'second relay destroyed', heavy_shield: 'BULWARK shield broken', boss_stagger: 'first CINDERHOUND stagger', boss_half: 'CINDERHOUND below 50 % AP', low_ap: 'player below 30 % AP', checkpoint: 'retry from checkpoint', complete: 'mission complete', failed: 'player destroyed', timeout: 'time limit', brief: 'briefing screen', others: 'see mission.json acts[].radio_on_start' },
  sounds, radio,
});

// ---------------------------------------------------------------------------- optional C++ rows for DataTables
const type = (rows, c) => {
  const v = rows.map((x) => x[c]).filter((x) => x !== '' && x !== undefined && x !== null);
  if (!v.length || v.some((x) => typeof x === 'object' || typeof x === 'string')) return ['FString', ''];
  if (v.every((x) => typeof x === 'boolean')) return ['bool', ' = false'];
  return /^(Act|Site|Count|Priority|MaxVoices|SampleRate|LoopStartSample|LoopEndSample|Channels|Bars|BeatsPerBar|MagSize|Burst|Ammo|AP|ApNormal|LinkedRelay|SupplyPod|ExtraAttackers)$/.test(c) ? ['int32', ' = 0'] : ['float', ' = 0.f'];
};
const h = ['// GENERATED by tools/ue5_export_data.mjs from ue5/data/DT_*.csv. Optional: only needed for Unreal DataTables.',
  '// Never compiled here (no Unreal in the build machine). An AI agent copies it to Source/<Project>/ as a NEW file and',
  '// builds the project once; import_overhaul.py then creates the DataTables by itself. Empty CSV cells become 0.', '#pragma once', '',
  '#include "CoreMinimal.h"', '#include "Engine/DataTable.h"', '#include "IronwakeOverhaulRows.generated.h"', ''];
for (const [name, rows] of Object.entries(tables)) {
  h.push('USTRUCT(BlueprintType)', `struct FIWO${name.slice(3)}Row : public FTableRowBase`, '{', '\tGENERATED_BODY()', '');
  for (const c of [...new Set(rows.flatMap(Object.keys))].slice(1)) { const [t, d] = type(rows, c); h.push('\tUPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Ironwake")', `\t${t} ${c}${d};`, ''); }
  h.push('};', '');
}
files['../cpp_optional/IronwakeOverhaulRows.h'] = h.join('\n');

// ---------------------------------------------------------------------------- write / check
let stale = 0;
for (const d of [OUT, path.join(OUT, '../cpp_optional')]) fs.mkdirSync(d, { recursive: true });
for (const [f, body] of Object.entries(files)) {
  const p = path.join(OUT, f), old = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  if (/NaN|undefined|\[object/.test(body)) { console.error(`[ue5-data] ${f}: broken value`); stale++; }
  if (process.argv.includes('--check')) { if (old !== body) { stale++; console.log(`[ue5-data] ${f} is out of date`); } } else fs.writeFileSync(p, body);
  console.log(`[ue5-data] ${f} ${(body.length / 1024).toFixed(1)} KB${f.endsWith('.csv') ? `, ${body.trim().split('\n').length - 1} rows` : ''}`);
}
console.log(stale ? 'UE5 DATA FAILED' : 'UE5 DATA PASSED');
process.exit(stale ? 1 : 0);
