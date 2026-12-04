// 界面：导演台面板、机位切换、状态显示、字幕、片头字卡、键盘与触控
import { CAM_MODES } from './camera.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const ACTS = [
  ['sprint', '冲刺', 1], ['wheelie', '翘头', 1], ['stoppie', '翘尾', 1], ['spread', '展翅', 1],
  ['flap', '拍翅', 1], ['coast', '滑行', 1], ['weave', '蛇形', 1], ['fly', '起飞', 1],
  ['hop', '兔跳', 0], ['brake', '急刹', 0], ['bell', '鸣铃', 0], ['squawk', '鸣叫', 0], ['look', '回头', 0],
];
export const TIME_LIST = [['golden', '金色黄昏'], ['dusk', '蓝调时刻'], ['night', '午夜'], ['noon', '烈日正午']];
const TIME_LABEL = Object.fromEntries(TIME_LIST);
const TOGGLES = [['scope', '宽银幕'], ['slow', '慢动作'], ['grain', '胶片颗粒'], ['music', '配乐'], ['sfx', '音效'], ['glasses', '墨镜'], ['scarf', '围巾']];
const PAINTS = [['#b5121b', '胭脂红'], ['#12305c', '午夜蓝'], ['#16161a', '曜石黑'], ['#e07a1f', '落日橙'], ['#0f6b5c', '松石绿']];

export class UI {
  constructor(ctx) {
    Object.assign(this, ctx); // game, audio, world, post, rig
    this.kind = 'bike';
    this.grain = true;
    this._build();
    this._bind();
    this.setVehicle('bike');
  }

  _build() {
    for (const [id, label, toggle] of ACTS) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.act = id;
      if (!toggle) b.classList.add('shot');
      $('#acts').appendChild(b);
    }
    for (const [id, label] of TIME_LIST) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.time = id;
      $('#times').appendChild(b);
    }
    for (const [id, label] of TOGGLES) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.tog = id;
      $('#toggles').appendChild(b);
    }
    for (const [color, label] of PAINTS) {
      const i = document.createElement('i');
      i.style.background = color;
      i.dataset.color = color;
      i.title = label;
      $('#paints').appendChild(i);
    }
    const sp = document.createElement('span');
    sp.textContent = '座驾配色';
    $('#paints').appendChild(sp);
  }

  _bind() {
    const g = this.game;
    $('#acts').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.dataset.act;
      if (b.classList.contains('shot')) g.trigger(id);
      else g.setAct(id, !g.act[id]);
      this.sync();
    });
    $('#bike-speed').addEventListener('input', (e) => {
      g.cruise = e.target.value / 3.6;
      $('#bike-speed-v').textContent = e.target.value + ' km/h';
    });
    $('#car-speed').addEventListener('input', (e) => {
      g.drive.target = e.target.value / 3.6;
      $('#car-speed-v').textContent = e.target.value + ' km/h';
    });
    $('#drive-mode').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      g.setDrive(b.dataset.drive);
      this.sync();
    });
    $('#paints').addEventListener('click', (e) => {
      const i = e.target.closest('i');
      if (!i) return;
      g.setPaint(i.dataset.color);
      this.sync();
    });
    $('#times').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this.world.setTime(b.dataset.time);
      this.sync();
    });
    $('#toggles').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this.toggle(b.dataset.tog);
      this.sync();
    });
    $('#cams').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      g.setCam(b.dataset.cam);
      this.sync();
    });
    $('#cta').addEventListener('click', () => g.toggleVehicle());
    // 点完按钮就让它失焦，免得之后按空格 / 回车又触发一次
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button');
      if (b) b.blur();
    });
    $('#panel-toggle').addEventListener('click', () => $('#panel').classList.toggle('closed'));
    for (const b of $$('#pad button')) {
      const k = b.dataset.pad;
      const set = (v) => (e) => {
        e.preventDefault();
        g.touch[k] = v;
        b.classList.toggle('on', v);
      };
      b.addEventListener('pointerdown', set(true));
      b.addEventListener('pointerup', set(false));
      b.addEventListener('pointerleave', set(false));
      b.addEventListener('pointercancel', set(false));
    }
    window.addEventListener('keydown', (e) => {
      const block = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
      if (block.includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      g.keys[e.code] = true;
      if (e.target && e.target.tagName === 'INPUT') return;
      switch (e.code) {
        case 'Space':
          if (g.state === 'bike') g.trigger('hop');
          break;
        case 'KeyC':
          g.toggleVehicle();
          break;
        case 'KeyH':
          document.body.classList.toggle('nohud');
          break;
        case 'KeyM':
          this.toggle('music');
          this.sync();
          break;
        case 'KeyT': {
          const names = TIME_LIST.map((t) => t[0]);
          this.world.setTime(names[(names.indexOf(this.world.timeName) + 1) % names.length]);
          this.sync();
          break;
        }
        case 'KeyF':
          this.fullscreen();
          break;
        case 'KeyR':
          this.rig.resetUser();
          break;
        case 'Tab':
          if (g.state === 'car') {
            g.setDrive(g.drive.auto ? 'manual' : 'auto');
            this.sync();
          }
          break;
        case 'KeyW':
        case 'ArrowUp':
        case 'KeyS':
        case 'ArrowDown':
          if (g.state === 'bike') this.nudgeSpeed(e.code === 'KeyW' || e.code === 'ArrowUp' ? 2 : -2);
          break;
        default:
          if (/^Digit[1-9]$/.test(e.code)) {
            const list = CAM_MODES[this.kind] || CAM_MODES.bike;
            const m = list[+e.code.slice(5) - 1];
            if (m) {
              g.setCam(m[0]);
              this.sync();
            }
          }
      }
    });
    window.addEventListener('keyup', (e) => {
      g.keys[e.code] = false;
    });
    window.addEventListener('blur', () => {
      for (const k in g.keys) g.keys[k] = false;
      for (const k in g.touch) g.touch[k] = false;
    });
  }

  nudgeSpeed(d) {
    const el = $('#bike-speed');
    el.value = Math.max(0, Math.min(60, +el.value + d));
    el.dispatchEvent(new Event('input'));
  }

  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }

  toggle(id) {
    const g = this.game;
    switch (id) {
      case 'scope':
        document.body.classList.toggle('scope');
        break;
      case 'slow':
        g.slowmo = !g.slowmo;
        break;
      case 'grain':
        this.grain = !this.grain;
        break;
      case 'music':
        this.audio.setMusic(!this.audio.musicOn);
        break;
      case 'sfx':
        this.audio.setSfx(!this.audio.sfxOn);
        break;
      case 'glasses':
        g.pelican.setGlasses(!g.pelican.glasses.visible);
        break;
      case 'scarf':
        g.scarfOn = !g.scarfOn;
        g.pelican.setScarf(g.scarfOn);
        break;
    }
  }

  setVehicle(kind) {
    this.kind = kind;
    const cams = $('#cams');
    cams.innerHTML = '<span class="lbl">机位</span>';
    for (const [id, label] of CAM_MODES[kind] || CAM_MODES.bike) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.cam = id;
      cams.appendChild(b);
    }
    $('#sec-bike').style.display = kind === 'bike' ? '' : 'none';
    $('#sec-car').style.display = kind === 'car' ? '' : 'none';
    $('#cta').textContent = kind === 'bike' ? '🚗 上车' : '🚲 下车骑自行车';
    this.sync();
  }

  sync() {
    const g = this.game;
    for (const b of $$('#acts button')) {
      if (!b.classList.contains('shot')) b.classList.toggle('on', !!g.act[b.dataset.act]);
    }
    for (const b of $$('#drive-mode button')) b.classList.toggle('on', (b.dataset.drive === 'auto') === g.drive.auto);
    for (const i of $$('#paints i')) i.classList.toggle('on', i.dataset.color === g.paint);
    for (const b of $$('#times button')) b.classList.toggle('on', b.dataset.time === this.world.timeName);
    for (const b of $$('#toggles button')) {
      const id = b.dataset.tog;
      let on;
      switch (id) {
        case 'scope': on = document.body.classList.contains('scope'); break;
        case 'slow': on = g.slowmo; break;
        case 'grain': on = this.grain; break;
        case 'music': on = this.audio.musicOn; break;
        case 'sfx': on = this.audio.sfxOn; break;
        case 'glasses': on = g.pelican.glasses.visible; break;
        case 'scarf': on = g.scarfOn; break;
      }
      b.classList.toggle('on', !!on);
    }
    for (const b of $$('#cams button')) b.classList.toggle('on', b.dataset.cam === this.rig.mode);
    $('#st-time').textContent = TIME_LABEL[this.world.timeName];
    const car = this.kind === 'car';
    $('#pad').classList.toggle('show', car && !g.drive.auto);
    $('#drive-hint').textContent = g.drive.auto
      ? '自动驾驶中：自动跟车、变道超车。按任意驾驶键即可接管。'
      : 'W/↑ 油门 · S/↓ 刹车 · A D/← → 转向 · Shift 氮气 · 空格 手刹漂移';
  }

  status() {
    const g = this.game;
    let mode;
    switch (g.state) {
      case 'bike': mode = '骑行中'; break;
      case 'toCar': mode = '上车中'; break;
      case 'car': mode = g.drive.auto ? '驾驶中 · 自动驾驶' : '驾驶中 · 人工接管'; break;
      case 'toBike': mode = '下车中'; break;
      case 'crash': mode = 'CUT!'; break;
      default: mode = '待机';
    }
    $('#st-mode').textContent = mode;
    const sp = g.state === 'bike' || g.state === 'toCar' ? g.bs.v : g.cs.v;
    $('#st-speed').textContent = Math.round(sp * 3.6) + ' km/h';
  }

  caption(text, dur = 3.6) {
    const el = $('#caption');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._capT);
    this._capT = setTimeout(() => el.classList.remove('show'), dur * 1000);
  }

  card(title, sub, dur = 1.6) {
    const el = $('#card');
    el.querySelector('b').textContent = title;
    el.querySelector('span').textContent = sub;
    el.classList.add('show');
    clearTimeout(this._cardT);
    this._cardT = setTimeout(() => el.classList.remove('show'), dur * 1000);
  }

  toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), 1800);
  }

  fade(on) {
    $('#fade').classList.toggle('on', on);
  }

  skipTitles() {
    this._cancel = true;
  }

  async titles() {
    const el = $('#titles');
    this._cancel = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cards = [
      ['<small>MINIMAX PICTURES</small>呈献', 'present', 1900, () => this.audio.hit()],
      ['一只鹈鹕', 'serif', 1500, null],
      ['一辆自行车', 'serif', 1500, null],
      ['它本可以一直蹬下去', 'serif', 1900, null],
      ['<small>今年夏天</small>鹈鹕：公路之王<em>PELICAN · KING OF THE ROAD</em>', 'serif main', 3000, () => this.audio.braam(0, 36.71, 0.6)],
    ];
    for (const [html, cls, hold, fx] of cards) {
      if (this._cancel) break;
      el.innerHTML = `<div class="line ${cls}">${html}</div>`;
      await sleep(40);
      if (this._cancel) break;
      el.firstChild.classList.add('show');
      if (fx) fx();
      await sleep(hold);
      if (this._cancel) break;
      el.firstChild.classList.remove('show');
      await sleep(950);
    }
    el.innerHTML = '';
  }
}
