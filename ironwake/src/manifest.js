// src/manifest.js — THE asset manifest. Every external file the game loads is listed here.
//
//   id: { url, type }        type: 'gltf' | 'texture' | 'audio' | 'json'
//
// Rules (see docs/ARCHITECTURE.md "Assets"):
//   * Add an entry ONLY when the file exists (tools/check.mjs fails on missing files).
//   * Code asks for assets by id: await game.assets.gltf('mech_player'). An id that is
//     not in the manifest (or fails to load) returns null / a procedural placeholder, so
//     the game never hard-crashes while art is still being produced.
//   * tools/build.mjs embeds every file listed here as a base64 data: URI in the single
//     file build (dist/ironwake.html). Keep the total under ~14 MB.
//   * URLs are relative to index.html.
//
// Suggested ids (owners add them when their files land):
//   mech_player, mech_nightjar, mech_caracal, mech_boss    assets/mech/*.glb   (node contract: src/mech/rig.js)
//   wpn_rifle, wpn_blade, wpn_missile, wpn_cannon   assets/mech/*.glb (optional, attached to mounts)
//   arena                         assets/arena/arena.glb (COL_/SPAWN_/OBJ_ conventions: src/world/arena.js)
//   enemy_mt, enemy_drone, enemy_turret   assets/enemies/*.glb
//   tex_*                         assets/textures/*.png|jpg|ktx2
//   sfx_*, music_*                assets/audio/*.ogg|mp3
import { SFX_MANIFEST } from './audio/sfx_table.js'; // generated: rendered sound effects

export const MANIFEST = {
  // arena (owner: arena artist) — blender/arena/build_arena.py + textures.py
  arena: { url: 'assets/arena/arena.glb', type: 'gltf' },
  tex_arena_concrete_a: { url: 'assets/arena/tex/concrete_a.webp', type: 'texture' },
  tex_arena_concrete_n: { url: 'assets/arena/tex/concrete_n.webp', type: 'texture' },
  tex_arena_concrete_d: { url: 'assets/arena/tex/concrete_d.webp', type: 'texture' },
  tex_arena_slab_a: { url: 'assets/arena/tex/slab_a.webp', type: 'texture' },
  tex_arena_slab_n: { url: 'assets/arena/tex/slab_n.webp', type: 'texture' },
  tex_arena_slab_d: { url: 'assets/arena/tex/slab_d.webp', type: 'texture' },
  tex_arena_ash_a: { url: 'assets/arena/tex/ash_a.webp', type: 'texture' },
  tex_arena_ash_n: { url: 'assets/arena/tex/ash_n.webp', type: 'texture' },
  tex_arena_ash_d: { url: 'assets/arena/tex/ash_d.webp', type: 'texture' },
  tex_arena_steel_a: { url: 'assets/arena/tex/steel_a.webp', type: 'texture' },
  tex_arena_steel_n: { url: 'assets/arena/tex/steel_n.webp', type: 'texture' },
  tex_arena_steel_d: { url: 'assets/arena/tex/steel_d.webp', type: 'texture' },
  tex_arena_corr_a: { url: 'assets/arena/tex/corr_a.webp', type: 'texture' },
  tex_arena_corr_n: { url: 'assets/arena/tex/corr_n.webp', type: 'texture' },
  tex_arena_corr_d: { url: 'assets/arena/tex/corr_d.webp', type: 'texture' },
  tex_arena_trim_a: { url: 'assets/arena/tex/trim_a.webp', type: 'texture' },
  tex_arena_trim_n: { url: 'assets/arena/tex/trim_n.webp', type: 'texture' },
  tex_arena_trim_d: { url: 'assets/arena/tex/trim_d.webp', type: 'texture' },
  tex_arena_detail: { url: 'assets/arena/tex/detail.webp', type: 'texture' },
  tex_arena_noise: { url: 'assets/arena/tex/noise.webp', type: 'texture' },
  tex_arena_decal: { url: 'assets/arena/tex/decal.webp', type: 'texture' },
  tex_arena_splat: { url: 'assets/arena/tex/splat.webp', type: 'texture' },
  tex_arena_water: { url: 'assets/arena/tex/water.webp', type: 'texture' },
  // mech lane (blender/mech/build_player.py, build_boss.py; node contract: src/mech/rig.js)
  mech_player: { url: 'assets/mech/mech_player.glb', type: 'gltf' },       // RIG-07 IRONWAKE
  mech_nightjar: { url: 'assets/mech/mech_nightjar.glb', type: 'gltf' },   // RIG-13 (default rig)
  mech_caracal: { url: 'assets/mech/mech_caracal.glb', type: 'gltf' },     // RIG-21; only the chosen rig is decoded (player.js)
  mech_boss: { url: 'assets/mech/mech_boss.glb', type: 'gltf' },
  // enemies lane (blender/enemies/build_*.py; node contract: src/enemies/models.js)
  enemy_mt: { url: 'assets/enemies/enemy_mt.glb', type: 'gltf' },
  enemy_drone: { url: 'assets/enemies/enemy_drone.glb', type: 'gltf' },
  enemy_relay: { url: 'assets/enemies/enemy_relay.glb', type: 'gltf' },
  enemy_heavy: { url: 'assets/enemies/enemy_heavy.glb', type: 'gltf' },
  // UI fonts (owner: mission/HUD designer; OFL, built by assets/fonts/build_fonts.py;
  // registered with the FontFace API by src/ui/fonts.js)
  font_label_500: { url: 'assets/fonts/barlow-condensed-500.woff2', type: 'binary' },
  font_label_600: { url: 'assets/fonts/barlow-condensed-600.woff2', type: 'binary' },
  font_label_700: { url: 'assets/fonts/barlow-condensed-700.woff2', type: 'binary' },
  font_mono_400: { url: 'assets/fonts/share-tech-mono-400.woff2', type: 'binary' },
  font_jp_400: { url: 'assets/fonts/noto-sans-jp-400-subset.woff2', type: 'binary' },
  font_jp_700: { url: 'assets/fonts/noto-sans-jp-700-subset.woff2', type: 'binary' },
  font_num_500: { url: 'assets/fonts/barlow-semi-condensed-500-num.woff2', type: 'binary' }, // large numerals (tabular)
  // weapons/VFX lane (assets/fx/bake_fx.py; channel layout in src/fx/textures.js)
  tex_fx_puff: { url: 'assets/fx/fx_puff.webp', type: 'texture' },
  tex_fx_misc: { url: 'assets/fx/fx_misc.webp', type: 'texture' },
  tex_fx_fire: { url: 'assets/fx/fx_fire.jpg', type: 'texture' },   // 8x8 fireball->smoke flipbook (assets/fx/bake_fire.py)
  // audio lane: handler LEDGER voice-over (assets/audio/build_vo.py; played by src/audio/audio.js radio())
  sfx_radio_brief: { url: 'assets/audio/vo/radio_brief.mp3', type: 'audio' },
  sfx_radio_start: { url: 'assets/audio/vo/radio_start.mp3', type: 'audio' },
  sfx_radio_mt_half: { url: 'assets/audio/vo/radio_mt_half.mp3', type: 'audio' },
  sfx_radio_relays: { url: 'assets/audio/vo/radio_relays.mp3', type: 'audio' },
  sfx_radio_relay_last: { url: 'assets/audio/vo/radio_relay_last.mp3', type: 'audio' },
  sfx_radio_boss: { url: 'assets/audio/vo/radio_boss.mp3', type: 'audio' },
  sfx_radio_boss_stagger: { url: 'assets/audio/vo/radio_boss_stagger.mp3', type: 'audio' },
  sfx_radio_boss_half: { url: 'assets/audio/vo/radio_boss_half.mp3', type: 'audio' },
  sfx_radio_low_ap: { url: 'assets/audio/vo/radio_low_ap.mp3', type: 'audio' },
  sfx_radio_complete: { url: 'assets/audio/vo/radio_complete.mp3', type: 'audio' },
  sfx_radio_failed: { url: 'assets/audio/vo/radio_failed.mp3', type: 'audio' },
  sfx_radio_timeout: { url: 'assets/audio/vo/radio_timeout.mp3', type: 'audio' },
  sfx_radio_storm: { url: 'assets/audio/vo/radio_storm.mp3', type: 'audio' },
  sfx_radio_relay_first: { url: 'assets/audio/vo/radio_relay_first.mp3', type: 'audio' },
  sfx_radio_heavy: { url: 'assets/audio/vo/radio_heavy.mp3', type: 'audio' },
  sfx_radio_heavy_shield: { url: 'assets/audio/vo/radio_heavy_shield.mp3', type: 'audio' },
  sfx_radio_heavy_down: { url: 'assets/audio/vo/radio_heavy_down.mp3', type: 'audio' },
  sfx_radio_furnace: { url: 'assets/audio/vo/radio_furnace.mp3', type: 'audio' },
  sfx_radio_checkpoint: { url: 'assets/audio/vo/radio_checkpoint.mp3', type: 'audio' },
  // audio lane: rendered sound effects sfx_<id>_<variant> (assets/audio/sfx/build_sfx.py)
  ...SFX_MANIFEST,
  // music lane: recorded score "PIER SEVEN" (assets/audio/score/build.py; streamed by src/audio/score.js)
  music_cues: { url: 'assets/audio/score/cues.json', type: 'json' },
  music_act1_base: { url: 'assets/audio/score/act1_base.ogg', type: 'audio' },
  music_act1_add: { url: 'assets/audio/score/act1_add.ogg', type: 'audio' },
  music_act1_lead: { url: 'assets/audio/score/act1_lead.ogg', type: 'audio' },
  music_act2_base: { url: 'assets/audio/score/act2_base.ogg', type: 'audio' },
  music_act2_add: { url: 'assets/audio/score/act2_add.ogg', type: 'audio' },
  music_act2_lead: { url: 'assets/audio/score/act2_lead.ogg', type: 'audio' },
  music_act3_base: { url: 'assets/audio/score/act3_base.ogg', type: 'audio' },
  music_act3_add: { url: 'assets/audio/score/act3_add.ogg', type: 'audio' },
  music_act3_lead: { url: 'assets/audio/score/act3_lead.ogg', type: 'audio' },
  music_act4_base: { url: 'assets/audio/score/act4_base.ogg', type: 'audio' },
  music_act4_add: { url: 'assets/audio/score/act4_add.ogg', type: 'audio' },
  music_act4_lead: { url: 'assets/audio/score/act4_lead.ogg', type: 'audio' },
  music_boss2: { url: 'assets/audio/score/boss2.ogg', type: 'audio' },
  music_title: { url: 'assets/audio/score/title.ogg', type: 'audio' },
  music_briefing: { url: 'assets/audio/score/briefing.ogg', type: 'audio' },
  music_victory: { url: 'assets/audio/score/victory.ogg', type: 'audio' },
  music_defeat: { url: 'assets/audio/score/defeat.ogg', type: 'audio' },
  music_results: { url: 'assets/audio/score/results.ogg', type: 'audio' },
};
