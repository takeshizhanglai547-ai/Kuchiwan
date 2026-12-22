// src/game/difficulty.js — selectable difficulty: one table, one hook. Owner: stage lane.
//
// FOR A MENU ROW (ui lane):   game.setDifficulty('easy' | 'normal' | 'hard')   game.difficulty -> name
//                             DIFFICULTIES = the names in order, DIFFICULTY[name].label / .labelJp
// Both exist once the mission system has booted; the choice also comes from `?difficulty=hard`.
// It survives restarts of the mission; storing it between visits is the menu's job.
// Incoming damage changes at once; armour and attack tokens apply to whatever arrives next.
//
//   damage  multiplier on every AP point the player loses (weapons, rams, slag alike)
//   ap      multiplier on the armour of every encounter unit (not on the relays' barrier rules)
//   tokens  added to the act's caps on how many units may aim + fire at once (never below 1)
export const DIFFICULTY = {
  easy: { label: 'EASY', labelJp: '易', damage: 0.55, ap: 0.85, tokens: -1 },
  normal: { label: 'NORMAL', labelJp: '標準', damage: 1, ap: 1, tokens: 0 },
  hard: { label: 'HARD', labelJp: '難', damage: 1.45, ap: 1.15, tokens: 1 },
};
export const DIFFICULTIES = Object.keys(DIFFICULTY);
export const DEFAULT_DIFFICULTY = 'normal';

/** Any spelling a menu, a URL or a save may hold -> a valid name. */
export function difficultyName(v) {
  const k = String(v ?? '').toLowerCase();
  return Object.hasOwn(DIFFICULTY, k) ? k : DEFAULT_DIFFICULTY;
}
/** The act's token caps under a difficulty; a cap of 0 stays 0. */
export function scaleTokens(tokens, d) {
  const out = {};
  for (const k in tokens) out[k] = tokens[k] > 0 ? Math.max(1, tokens[k] + d.tokens) : tokens[k];
  return out;
}
/** Set a unit's armour to `k` x its class value; safe to repeat on a pooled unit. */
export function setArmour(e, k) {
  if (e._apClass === undefined) e._apClass = e.apMax;
  e.apMax = Math.round(e._apClass * k); e.ap = e.apMax;
  if (e._apSeen !== undefined) e._apSeen = e.ap;      // BULWARK books zone damage from this value
}

/** Adds game.difficulty / game.setDifficulty(name). Called once by the mission system. */
export function installDifficulty(game) {
  let name = difficultyName((game.params && game.params.difficulty) || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('difficulty')));
  const apply = () => { if (game.player) game.player.damageMul = DIFFICULTY[name].damage; };
  Object.defineProperty(game, 'difficulty', { get: () => name, configurable: true });
  game.setDifficulty = (n) => { name = difficultyName(n); apply(); return name; };
  return { get cfg() { return DIFFICULTY[name]; }, apply };
}
