// 撮影用の場面。各担当は自分の場面を追記してよい。setup(game) で配置し、cam を返す/指定する。
// cam: [位置],[注視点],fov。steps: 撮影前に進める60Hzステップ数。hour: 時刻。
export const SHOTS = {
  overview: { hour: 10, cam: [[140, 110, 200], [0, 0, 0], 55], steps: 2 },
  village: { hour: 10, cam: [[25, 9, 45], [30, 4, -40], 60], steps: 2 },
  paddies: { hour: 9, cam: [[112, 8, 120], [170, 0, 20], 55], steps: 2 },
  home: { hour: 9, cam: [[-36, 5, 30], [-62, 2, 44], 55], steps: 2 },
  station: { hour: 14, cam: [[60, 6, 215], [40, 2, 252], 60], steps: 2 },
  shrine: { hour: 16.5, cam: [[-236, 8, -160], [-262, 8, -196], 60], steps: 2 },
  racetrack: { hour: 13, cam: [[215, 14, 165], [320, 0, 160], 60], steps: 2 },
  villa: { hour: 11, cam: [[211, 14.6, -136], [218.5, 13.4, -186], 60], steps: 2 },
  dusk: { hour: 18.2, cam: [[0, 7, 20], [80, 6, -60], 60], steps: 2 },
  night: { hour: 21, cam: [[25, 5, 0], [50, 3, -50], 60], steps: 2 },
  rain: { hour: 12, weather: 'rain', cam: [[25, 5, 20], [45, 3, -50], 60], steps: 60 },
  player: { hour: 10, steps: 30 },   // cam省略 = ゲームカメラ
  // --- U 画面
  u_hud: { hour: 10, steps: 30, setup: (g) => { g.ui.objective('[[回覧板]]を佐久間さんに届ける'); g.ui.subtitle('[[競馬場]]の場所、忘れたな……', { who: 'ウメ', sec: 30 }); g.ui.prompt('E', '話す'); } },
  u_map: { hour: 10, steps: 2, setup: (g) => { g.ui.openMap(); } },
  u_pause: { hour: 10, steps: 2, setup: (g) => { g.ui.openPause('settings'); } },
  // W 世界
  w_river: { hour: 8.5, cam: [[-140, 3.2, -96], [-150, 0, -20], 62], steps: 2 },
  w_forest: { hour: 10.5, cam: [[-255, 5.5, -168], [-262, 9, -200], 65], steps: 2 },
  w_fall: { hour: 11, cam: [[-206, 16.5, -309], [-226, 18, -318], 60], steps: 2 },
  w_cave: { hour: 10, cam: [[-316, 8, 46], [-332, 7, 40], 60], steps: 2 },
  w_lane: { hour: 7, cam: [[-31, 3.6, 24], [-41, 3, 70], 62], steps: 2 },
  w_high: { hour: 9, cam: [[-330, 70, 320], [40, 0, -60], 55], steps: 2 },
  w_sunset: { hour: 17.6, cam: [[110, 4.5, 60], [30, 6, 80], 60], steps: 2 },
  w_villa: { hour: 10, cam: [[211, 14.6, -136], [218.5, 13.4, -186], 62], steps: 2 },
  w_estate: { hour: 10, cam: [[196, 22, -146], [220, 12, -182], 60], steps: 2 },
  w_terrace: { hour: 9.5, cam: [[14, 12, -150], [-60, 6, -210], 58], steps: 2 },
  w_in_ume: { hour: 10, cam: [[-55.6, 3.9, 45], [-64, 3.0, 40], 68], steps: 2 },
  w_in_store: { hour: 14, cam: [[63, 4.7, -50.6], [60, 4.0, -58], 68], steps: 2 },
  w_in_villa: { hour: 14, cam: [[218, 14, -181], [222, 13.2, -191], 68], steps: 2 },
  // --- W2 水
  river_upper: { hour: 10, cam: [[-139, 8.5, -398], [-138, 5, -378], 60], steps: 40 },
  river_rapids: { hour: 10, cam: [[-151, 1.5, -30], [-150.5, -0.8, -45], 60], steps: 40 },
  river_mouth: { hour: 9, cam: [[-150, 14, 330], [-150, -3, 410], 60], steps: 40 },
  waterfall: { hour: 11, cam: [[-213, 17, -314], [-227, 17, -318], 60], steps: 90 },
  beach: { hour: 15, cam: [[-28, -1.3, 396], [-75, -3, 404], 60], steps: 60 },
  cape: { hour: 10, cam: [[-322, 1.5, 460], [-372, -1, 463], 60], steps: 60 },
  harbor: { hour: 10, cam: [[66, 5, 358], [120, -2, 380], 60], steps: 40 },
  sea_dusk: { hour: 18, cam: [[-60, 0.5, 384], [-140, -1, 480], 60], steps: 40 },
  // --- M 任務・遊び
  m_opening: { steps: 60, setup: (g) => { g.events.emit('game:new', {}); } },
  m_intro: { steps: 20, setup: (g) => { g.missions.start('m01', { force: true }); } },
  m_race: { hour: 13, steps: 500, setup: (g) => { g.player.teleport(317, 181, 2.9); g.activities.play('horserace', { horse: 1, stake: 500 }, () => {}); } },
  m_gateball: { hour: 9, steps: 60, setup: (g) => { g.player.teleport(-160, 126, 0); g.activities.play('gateball', { level: 0.6, turns: 5 }, () => {}); } },
  m_daikon: { hour: 9, steps: 60, setup: (g) => { g.player.teleport(-41, -66.5, 0); g.activities.play('daikon', {}, () => {}); } },
  // --- H 人物
  char_lineup: { hour: 10, cam: [[-46, 3.1, 56.4], [-46, 2.75, 46], 40], steps: 2, setup: (g) => charShot(g, ['ume', 'kiyo', 'jiji', 'baba', 'oyaji', 'okami', 'wakamono', 'musume', 'police', 'riot', 'saionji', 'worker', 'jockey'].map((id, i) => ({ id, x: -46 + (i - 6) * 0.95, z: 47, h: 0, clip: 'idle' }))) },
  char_ume_face: { hour: 9.5, cam: [[-50.62, 3.42, 48.15], [-51, 3.31, 47], 28], steps: 2, setup: (g) => charShot(g, [{ id: 'ume', x: -51, z: 47, h: 0.1, clip: 'idle' }, { id: 'kiyo', x: -50.3, z: 46.75, h: 0.1, clip: 'idle' }]) },
  char_clips: { hour: 10, cam: [[-51, 5, 56.5], [-51, 2.6, 46], 46], steps: 2, setup: (g) => charShot(g, ['run_mad', 'swing2h', 'swing', 'kick', 'bow', 'dance', 'taiso', 'farm', 'throw', 'aim_rifle', 'cower', 'cheer', 'sit', 'ride_scooter', 'phone', 'jump'].map((clip, i) => ({ id: i % 2 ? 'ume' : ['ume', 'oyaji', 'baba', 'police'][(i >> 1) % 4], x: -51 + ((i % 8) - 3.5) * 1.35, z: 48.5 - (i >> 3) * 2.6, h: 0.6, clip, u: 0.4 }))) },
  // --- N 住民・警察・動物
  n_home: { hour: 9, steps: 120 },
  n_street: { hour: 10, steps: 420, setup: (g) => { g.player.teleport(30, -41, -1.4); } },
  n_riot: { hour: 14, steps: 780, setup: (g) => { g.player.teleport(27, -60, 0); g.wanted.set(4); } },
};
async function charShot(g, L) {
  const { Character } = await import('../chars/character.js'); for (const c of g._charShot || []) c.dispose(); const made = g._charShot = [];
  for (const o of L) { const c = new Character(g, o.id, { seed: 1, variant: 0 }); await c.ready; made.push(c); c.root.position.set(o.x, g.world?.heightAt?.(o.x, o.z) ?? 0, o.z); c.root.rotation.y = o.h; g.scene.add(c.root); c.play(o.clip, { fade: 0, loop: true }); const n = Math.round((o.u ?? 0.3) * (c.clipDur(o.clip) || 1) * 60); for (let i = 0; i < n; i++) c.update(1 / 60); c.root.updateMatrixWorld(true); }
}
