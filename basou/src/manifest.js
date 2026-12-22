// 素材一覧。id -> {url, type:'gltf'|'texture'|'binary'|'json'}。ビルド時に単一HTMLへ埋め込まれる。各担当が自分の区画に追記。
export const MANIFEST = {
  // --- H 人物
  // --- A 造形
  // --- W 世界
  // --- U フォント等
};
// data/*.json（必ず読む。無ければ null）
export const DATA = ['pois', 'roads', 'world', 'vehicles', 'weapons', 'npcs', 'missions', 'shops', 'activities', 'models'];
