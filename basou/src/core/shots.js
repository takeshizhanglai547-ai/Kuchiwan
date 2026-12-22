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
};
