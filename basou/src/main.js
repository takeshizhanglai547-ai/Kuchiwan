import { Game } from './core/game.js';
export const SYSTEM_MODULES = [
  { name: 'world', load: () => import('./world/index.js') },
  { name: 'sky', load: () => import('./world/sky.js') },
  { name: 'actors', load: () => import('./core/actors.js') },
  { name: 'vehicles', load: () => import('./player/vehicles.js') },
  { name: 'npcs', load: () => import('./npc/npcs.js') },
  { name: 'traffic', load: () => import('./npc/traffic.js') },
  { name: 'wanted', load: () => import('./npc/wanted.js') },
  { name: 'animals', load: () => import('./npc/animals.js') },
  { name: 'player', load: () => import('./player/player.js') },
  { name: 'combat', load: () => import('./player/combat.js') },
  { name: 'interact', load: () => import('./mission/interact.js') },
  { name: 'economy', load: () => import('./mission/economy.js') },
  { name: 'missions', load: () => import('./mission/missions.js') },
  { name: 'activities', load: () => import('./mission/activities.js') },
  { name: 'save', load: () => import('./mission/save.js') },
  { name: 'fx', load: () => import('./fx/fx.js') },
  { name: 'camera', load: () => import('./player/camera.js') },
  { name: 'audio', load: () => import('./audio/audio.js') },
  { name: 'ui', load: () => import('./ui/ui.js') },
  { name: 'render', load: () => import('./world/render.js') },
];
const boot = document.getElementById('boot');
const game = new Game();
globalThis.__game = game;
game.boot(SYSTEM_MODULES, (p, msg) => {
  const i = boot.querySelector('.boot-bar i'); if (i) i.style.width = Math.round(p * 100) + '%';
  if (msg) boot.querySelector('.boot-msg').textContent = msg;
}).then(() => boot.classList.add('done')).catch((e) => {
  console.error('[boot]', e);
  boot.querySelector('.boot-msg').textContent = '起動に失敗しました。最新の Chrome / Edge / Safari でお試しください。';
  const pre = document.createElement('pre'); pre.textContent = String(e && e.message || e); boot.append(pre);
});
