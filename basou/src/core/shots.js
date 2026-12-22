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
  villa: { hour: 11, cam: [[214, 10, -140], [218, 3, -186], 60], steps: 2 },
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
  // --- M 任務・遊び
  m_intro: { steps: 20, setup: (g) => { g.missions.start('m01', { force: true }); } },
  m_race: { hour: 13, steps: 500, setup: (g) => { g.player.teleport(317, 181, 2.9); g.activities.play('horserace', { horse: 1, stake: 500 }, () => {}); } },
  m_gateball: { hour: 9, steps: 60, setup: (g) => { g.player.teleport(-160, 126, 0); g.activities.play('gateball', { level: 0.6, turns: 5 }, () => {}); } },
  m_daikon: { hour: 9, steps: 60, setup: (g) => { g.player.teleport(-41, -66.5, 0); g.activities.play('daikon', {}, () => {}); } },
};
