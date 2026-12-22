// 素材一覧。id -> {url, type:'gltf'|'texture'|'binary'|'json'}。ビルド時に単一HTMLへ埋め込まれる。各担当が自分の区画に追記。
export const MANIFEST = {
  // --- H 人物
  // --- N 住民・動物
  animals: { url: 'assets/world/animals.glb', type: 'gltf' },
  // --- A 造形
  buildings: { url: 'assets/world/buildings.glb', type: 'gltf' },
  vehicles: { url: 'assets/world/vehicles.glb', type: 'gltf' },
  props: { url: 'assets/world/props.glb', type: 'gltf' },
  nature: { url: 'assets/world/nature.glb', type: 'gltf' },
  // --- W 世界
  heightmap: { url: 'data/heightmap.bin', type: 'binary' },
  surface: { url: 'data/surface.bin', type: 'binary' },
  tex_ground_col: { url: 'assets/tex/ground_col.webp', type: 'texture' },
  tex_ground_nrm: { url: 'assets/tex/ground_nrm.webp', type: 'texture' },
  // --- U フォント等
  font_black: { url: 'assets/fonts/black.woff2', type: 'binary' }, font_bold: { url: 'assets/fonts/bold.woff2', type: 'binary' }, font_brush: { url: 'assets/fonts/brush.woff2', type: 'binary' }, ui_logo: { url: 'assets/fonts/logo.webp', type: 'binary' },
};
// data/*.json（必ず読む。無ければ null）
export const DATA = ['pois', 'roads', 'world', 'vehicles', 'weapons', 'npcs', 'missions', 'shops', 'activities', 'models'];
