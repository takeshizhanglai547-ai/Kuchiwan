// 統括。固定60Hzシミュレーション＋可変描画。test=1 のときは window.__bs からのみ進む。
import * as THREE from 'three';
import { EventBus } from './events.js';
import { Rng } from './rng.js';
import { Assets } from './assets.js';
import { SystemRegistry } from './systems.js';
import { Input } from './input.js';
import { Physics } from './physics.js';
import { DATA } from '../manifest.js';
import { installTestApi } from './testapi.js';

export const STEP = 1 / 60;
const SIM_STATES = new Set(['play', 'cutscene', 'title']);

export class Game {
  constructor() {
    const q = new URLSearchParams(location.search);
    const h = globalThis.__BS_PARAMS || {};
    this.params = {
      test: q.get('test') === '1', skip: q.get('skip') === '1', debug: q.get('debug') === '1',
      seed: Number(q.get('seed') || 1337), quality: q.get('quality') || null, ...h,
    };
    this.isTouch = matchMedia('(pointer: coarse)').matches || q.get('touch') === '1';
    // auto画質: タッチ端末はlow、その他はhigh（実測FPSで render.js が下げてよい）
    this.settings = { quality: this.params.quality || (this.isTouch ? 'low' : 'high'), autoQuality: !this.params.quality && !this.params.test,
      volume: 0.8, music: 0.6, voice: true, invertY: false, sensitivity: 1, shake: 1, subtitles: true };
    this.events = new EventBus();
    this.rng = new Rng(this.params.seed);
    this.assets = new Assets(undefined, this.settings.quality);
    this.data = {};
    this.time = { t: 0, frame: 0, real: 0, fps: 60 };
    this.timeScale = 1;
    this.state = 'boot';
    this.systems = new SystemRegistry(this);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2400);
    this.camera.position.set(0, 60, 120);
    this.scene.add(this.camera);
    this._acc = 0; this._last = 0;
  }

  async boot(modules, progress = () => {}) {
    const canvas = document.getElementById('gl');
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.settings.quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: this.params.test });
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    progress(0.05, '村の台帳を読んでいます…');
    await Promise.all(DATA.map(async (id) => { this.data[id] = await this.assets.json('data_' + id, `data/${id}.json`); }));
    progress(0.12, '物理法則を思い出しています…');
    this.physics = new Physics(this); await this.physics.init();
    this.input = new Input(this);
    const total = modules.length; let done = 0;
    const wrapped = modules.map((m) => ({ name: m.name, load: async () => { const r = await m.load(); done++; progress(0.12 + 0.08 * done / total); return r; } }));
    this.systems.onInit = (name, i, n) => progress(0.2 + 0.8 * i / n, INIT_MSG[name]);
    await this.systems.loadAll(wrapped);
    this.resize(); addEventListener('resize', () => this.resize());
    this.physics.step(STEP);   // 起動直後のレイ/形状クエリが空にならないよう一度だけ進める
    this.systems.reset();
    this.physics.step(STEP);
    if (this.state === 'boot') this.setState(this.params.skip || !this.ui?.showTitle ? 'play' : 'title');
    if (this.state === 'title') this.ui.showTitle();
    if (this.params.test) installTestApi(this);
    else { this._last = performance.now(); this.renderer.setAnimationLoop((t) => this._loop(t)); }
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.events.emit('autopause'); });
  }

  setState(s) {
    if (s === this.state) return;
    const from = this.state; this.state = s; this.input?.flush();
    this.events.emit('state', { from, to: s });
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix();
    if (this.renderSys?.resize) this.renderSys.resize(w, h);
    else { this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.settings.quality === 'low' ? 1.25 : 1.75)); this.renderer.setSize(w, h, false); }
    this.events.emit('resize', { w, h });
  }

  step() {   // 固定 1/60 秒
    this.input.beginStep();
    if (SIM_STATES.has(this.state)) {
      const dt = STEP * this.timeScale;
      this.time.t += dt; this.time.frame++;
      this.systems.update(dt);
      this.physics.step(dt);
      this.systems.lateUpdate(dt);
    } else this.systems.menuUpdate(STEP);
    this.input.endStep();
  }

  renderFrame(alpha, real) {
    this.renderer.info.reset();
    this.systems.frame(alpha, real);
    if (!(this.renderSys && !this.renderSys.faulted && this.renderSys.draws)) this.renderer.render(this.scene, this.camera);
  }

  _loop(now) {
    const real = Math.max(0, Math.min(0.1, (now - this._last) / 1000)); this._last = now;
    this.time.real += real; this.time.fps += ((1 / Math.max(real, 1e-3)) - this.time.fps) * 0.05;
    this._acc += real; let n = 0;
    while (this._acc >= STEP && n < 6) { this.step(); this._acc -= STEP; n++; }
    if (n === 6) this._acc = 0;
    this.renderFrame(this._acc / STEP, real);
  }
}
const INIT_MSG = { world: '田んぼに水を張っています…', sky: '山の天気を伺っています…', vehicles: 'シニアカーを充電しています…', npcs: '村人を起こしています…', player: 'ウメさんの入れ歯をはめています…', missions: '回覧板に判子を押しています…', audio: '防災無線を試験しています…', render: '縁側の雨戸を開けています…' };
