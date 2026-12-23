// src/core/prefs.js — the ONE place that touches the player's saved settings (owner: UI lane).
//
//   readPrefs()       plain object ({} when nothing is stored or storage is blocked)
//   writePrefs(obj)   replaces it
// menus.js owns the contents (OPT_DEFAULT there, plus `rig`); player.js reads `rig` at boot, before the menus
// exist, so that only the chosen rig's GLB is ever decoded. Nobody calls this in test mode: captures and
// smoke runs never depend on what a browser has stored.
export const PREF_KEY = 'ironwake.options.v1';

export function readPrefs() {
  try {
    const v = JSON.parse(window.localStorage.getItem(PREF_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch (e) { return {}; }
}
export function writePrefs(o) {
  try { window.localStorage.setItem(PREF_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked */ }
}
