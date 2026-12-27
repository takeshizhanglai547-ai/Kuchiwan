// 素材一覧。id -> {url, type:'gltf'|'texture'|'binary'|'json', lo?:画質「軽い」用URL(tools/make_lo.mjs が生成), loMax?}。ビルド時に単一HTMLへ埋め込まれる。各担当が自分の区画に追記。
export const MANIFEST = {
  // --- H 人物
  char_anims: { url: 'assets/chars/anims.glb', type: 'gltf' },
  char_ume: { url: 'assets/chars/ume.glb', type: 'gltf', lo: 'assets/lo/char_ume.glb', loMax: 768 },
  char_kiyo: { url: 'assets/chars/kiyo.glb', type: 'gltf', lo: 'assets/lo/char_kiyo.glb', loMax: 768 },
  char_jiji: { url: 'assets/chars/jiji.glb', type: 'gltf', lo: 'assets/lo/char_jiji.glb', loMax: 768 },
  char_baba: { url: 'assets/chars/baba.glb', type: 'gltf', lo: 'assets/lo/char_baba.glb', loMax: 768 },
  char_oyaji: { url: 'assets/chars/oyaji.glb', type: 'gltf', lo: 'assets/lo/char_oyaji.glb', loMax: 768 },
  char_okami: { url: 'assets/chars/okami.glb', type: 'gltf', lo: 'assets/lo/char_okami.glb', loMax: 768 },
  char_wakamono: { url: 'assets/chars/wakamono.glb', type: 'gltf', lo: 'assets/lo/char_wakamono.glb', loMax: 768 },
  char_musume: { url: 'assets/chars/musume.glb', type: 'gltf', lo: 'assets/lo/char_musume.glb', loMax: 768 },
  char_police: { url: 'assets/chars/police.glb', type: 'gltf', lo: 'assets/lo/char_police.glb', loMax: 768 },
  char_riot: { url: 'assets/chars/riot.glb', type: 'gltf', lo: 'assets/lo/char_riot.glb', loMax: 768 },
  char_saionji: { url: 'assets/chars/saionji.glb', type: 'gltf', lo: 'assets/lo/char_saionji.glb', loMax: 768 },
  char_worker: { url: 'assets/chars/worker.glb', type: 'gltf', lo: 'assets/lo/char_worker.glb', loMax: 768 },
  char_jockey: { url: 'assets/chars/jockey.glb', type: 'gltf', lo: 'assets/lo/char_jockey.glb', loMax: 768 },
  // --- N 住民・動物
  animals: { url: 'assets/world/animals.glb', type: 'gltf' },
  // --- A 造形
  buildings: { url: 'assets/world/buildings.glb', type: 'gltf', lo: 'assets/lo/buildings.glb' },
  vehicles: { url: 'assets/world/vehicles.glb', type: 'gltf', lo: 'assets/lo/vehicles.glb' },
  props: { url: 'assets/world/props.glb', type: 'gltf', lo: 'assets/lo/props.glb' },
  nature: { url: 'assets/world/nature.glb', type: 'gltf', lo: 'assets/lo/nature.glb' },
  // --- W 世界
  heightmap: { url: 'data/heightmap.bin', type: 'binary' },
  surface: { url: 'data/surface.bin', type: 'binary' },
  water: { url: 'data/water.bin', type: 'binary' }, // W2 流れの場(tools/gen_water.mjs)
  outer: { url: 'data/outer.bin', type: 'binary' },
  tex_ground_col: { url: 'assets/tex/ground_col.webp', type: 'texture', lo: 'assets/lo/ground_col.webp', loMax: 2048 },
  tex_ground_nrm: { url: 'assets/tex/ground_nrm.webp', type: 'texture', lo: 'assets/lo/ground_nrm.webp', loMax: 2048 },
  tex_signs: { url: 'assets/tex/signs.webp', type: 'texture', lo: 'assets/lo/signs.webp', loMax: 1024 }, // 店の看板（W）
  // --- U フォント等
  font_black: { url: 'assets/fonts/black.woff2', type: 'binary' }, font_bold: { url: 'assets/fonts/bold.woff2', type: 'binary' }, font_brush: { url: 'assets/fonts/brush.woff2', type: 'binary' }, ui_logo: { url: 'assets/fonts/logo.webp', type: 'binary' },
};
// data/*.json（必ず読む。無ければ null）
export const DATA = ['pois', 'roads', 'world', 'vehicles', 'weapons', 'npcs', 'missions', 'shops', 'activities', 'models'];
