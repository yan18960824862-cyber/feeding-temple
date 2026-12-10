/* THE FEEDING TEMPLE · 仪式空间编排层
 * 依赖主脚本广播的 temple:offer / temple:cue / temple:void 事件。
 * 空间序列：GATE 山门 -> RELIC 神像 -> LIVE 祭祀大殿 -> (原吞噬终局) -> VOID。
 * 所有视频均为本地素材（参考视频拆分段），非真实直播，全部单机模拟。
 */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const resolve = p => globalThis.siyuBundledAsset ? globalThis.siyuBundledAsset(p) : p;
const root = document.documentElement;
root.classList.add('temple', 'temple-gate');

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduce.matches && !root.classList.contains('force-motion');
if (still()) root.classList.add('temple-still');

/* ---------- 音效引擎：用户提供的 Residual Resonance + WebAudio 合成低频 ---------- */
const AudioFX = (() => {
  let ctx = null, master = null, bed = null, bedGain = null, sfxGain = null;
  let muted = false, bedStarted = false;
  const BED_SRC = 'media/audio/residual-resonance.mp3';
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
      bedGain = ctx.createGain(); bedGain.gain.value = 0; bedGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = 1; sfxGain.connect(master);
      bed = new Audio(resolve(BED_SRC));
      bed.loop = true; bed.preload = 'auto';
      const node = ctx.createMediaElementSource(bed);
      node.connect(bedGain);
      return true;
    } catch (e) { return false; }
  }
  function ramp(g, to, secs) {
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(to, t + secs);
  }
  // 环境底床：进入庙宇后启动，音量随空间/阶段呼吸
  function startBed() {
    if (!ensure()) return;
    if (!bedStarted) { bedStarted = true; bed.play().catch(() => {}); }
    ramp(bedGain, 0.5, 3.5);
  }
  function bedLevel(v, secs) { if (ctx && bedStarted) ramp(bedGain, v, secs || 2.5); }
  function stopBed(secs) { if (ctx && bedStarted) ramp(bedGain, 0, secs || 2); }
  // —— 合成音效（全部 WebAudio 实时生成，无额外素材） ——
  function noiseBuf(secs) {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * secs), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  // 入殿重击：低频下坠 + 噪声轰鸣
  function boom(power) {
    if (!ensure()) return;
    const p = power || 1, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 1.4);
    g.gain.setValueAtTime(0.9 * p, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + 1.9);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(1.2);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(60, t + 1.1);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.55 * p, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    n.connect(f); f.connect(ng); ng.connect(sfxGain); n.start(t);
  }
  // 心跳：两下低鼓，随阶段加速
  let heartTimer = 0, heartRate = 0;
  function thump(vol) {
    const t = ctx.currentTime;
    [0, 0.22].forEach((off, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(55, t + off);
      o.frequency.exponentialRampToValueAtTime(30, t + off + 0.16);
      g.gain.setValueAtTime((i ? 0.5 : 0.8) * vol, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.22);
      o.connect(g); g.connect(sfxGain); o.start(t + off); o.stop(t + off + 0.25);
    });
  }
  function heartbeat(bpm, vol) {
    if (!ensure()) return;
    heartRate = bpm;
    if (heartTimer) return;
    const tick = () => {
      if (!heartRate) { heartTimer = 0; return; }
      if (!muted) thump(vol || 0.5);
      heartTimer = setTimeout(tick, 60000 / heartRate);
    };
    tick();
  }
  function heartStop() { heartRate = 0; if (heartTimer) { clearTimeout(heartTimer); heartTimer = 0; } }
  // 吞噬吸力：噪声上扫 + 低吼
  function suck() {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(1.6);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(180, t);
    f.frequency.exponentialRampToValueAtTime(1600, t + 0.9);
    f.frequency.exponentialRampToValueAtTime(90, t + 1.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.55);
    n.connect(f); f.connect(g); g.connect(sfxGain); n.start(t);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(48, t);
    o.frequency.linearRampToValueAtTime(36, t + 1.5);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
    og.gain.setValueAtTime(0.22, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    o.connect(lp); lp.connect(og); og.connect(sfxGain); o.start(t); o.stop(t + 1.6);
  }
  // 耳语：细碎高频噪声掠过（阶段跃迁点缀）
  function whisper() {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(2.2);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(2400, t);
    f.frequency.linearRampToValueAtTime(3600, t + 1.1);
    f.frequency.linearRampToValueAtTime(1800, t + 2.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.8);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    n.connect(f); f.connect(g);
    if (pan) { pan.pan.setValueAtTime(-0.7, t); pan.pan.linearRampToValueAtTime(0.7, t + 2.1); g.connect(pan); pan.connect(sfxGain); }
    else g.connect(sfxGain);
    n.start(t);
  }
  // 终局钟声：低沉长鸣
  function toll() {
    if (!ensure()) return;
    const t = ctx.currentTime;
    [65, 97.5, 130.8].forEach((fr, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = fr;
      g.gain.setValueAtTime(0.35 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 6);
      o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + 6.1);
    });
  }
  function setMuted(m) {
    muted = m;
    if (ctx && master) ramp(master, m ? 0 : 1, 0.4);
    try { localStorage.setItem('temple-muted', m ? '1' : '0'); } catch (e) {}
  }
  try { muted = localStorage.getItem('temple-muted') === '1'; } catch (e) {}
  return { startBed, bedLevel, stopBed, boom, heartbeat, heartStop, suck, whisper, toll, setMuted, get muted() { return muted; } };
})();

/* ---------- 声音开关按钮 ---------- */
const soundBtn = document.createElement('button');
soundBtn.id = 'temple-sound'; soundBtn.type = 'button';
soundBtn.setAttribute('aria-label', '声音开关');
function paintSound() {
  soundBtn.textContent = AudioFX.muted ? '声音 · 关' : '声音 · 开';
  soundBtn.classList.toggle('off', AudioFX.muted);
}
paintSound();
soundBtn.addEventListener('click', () => { AudioFX.setMuted(!AudioFX.muted); paintSound(); });
document.body.append(soundBtn);

/* ---------- 构建 DOM ---------- */
const gate = document.createElement('div');
gate.id = 'temple-gate'; gate.className = 'temple-layer';
gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-label', '山门入口');
gate.innerHTML =
  '<video class="temple-video" muted loop playsinline preload="auto" poster="' + resolve('media/temple/gate-poster.jpg') + '"></video>' +
  '<div class="temple-shade"></div><div class="temple-grain"></div><div class="gate-veil"></div>' +
  '<div class="gate-center">' +
  '<p class="gate-kicker">A FICTIONAL RITUAL SPACE</p>' +
  '<h1 class="gate-title">THE FEEDING TEMPLE</h1>' +
  '<p class="gate-sub">欲望供奉所</p>' +
  '<button class="gate-enter" type="button">进入庙宇</button>' +
  '<p class="gate-note">虚构仪式 · 单机模拟 · 非真实直播</p>' +
  '</div>' +
  '<button class="gate-skip" type="button">跳过 ›</button>';

const relic = document.createElement('div');
relic.id = 'temple-relic'; relic.className = 'temple-layer'; relic.hidden = true;
relic.setAttribute('aria-hidden', 'true');
relic.innerHTML =
  '<video class="temple-video" muted playsinline preload="auto"></video>' +
  '<div class="temple-shade"></div><div class="temple-grain"></div>' +
  '<button class="relic-skip" type="button">跳过 ▸</button>';

const frame = document.createElement('div');
frame.id = 'temple-frame'; frame.setAttribute('aria-hidden', 'true');
frame.innerHTML =
  '<video class="frame-video" muted loop playsinline preload="metadata"></video>' +
  '<div class="frame-tint"></div><div class="frame-vignette"></div>';

const nav = document.createElement('nav');
nav.id = 'temple-nav'; nav.setAttribute('aria-label', '空间位置');
nav.innerHTML = ['山门', '神像', '大殿', '终局'].map((t, i) =>
  '<span class="tnode" data-i="' + i + '"><i></i>' + t + '</span>').join('');

const stageTag = document.createElement('div');
stageTag.id = 'temple-stage'; stageTag.setAttribute('aria-hidden', 'true');
stageTag.textContent = 'AWAKENING · 苏醒';

const voidLayer = document.createElement('div');
voidLayer.id = 'temple-void'; voidLayer.className = 'temple-layer'; voidLayer.hidden = true;
voidLayer.setAttribute('role', 'dialog'); voidLayer.setAttribute('aria-label', '终局');
voidLayer.innerHTML =
  '<video class="temple-video" muted loop playsinline preload="auto"></video>' +
  '<video class="void-white" muted loop playsinline preload="metadata"></video>' +
  '<div class="temple-shade"></div><div class="temple-grain"></div>' +
  '<div class="void-center">' +
  '<p class="void-line" data-t="1200">它吃饱了。</p>' +
  '<p class="void-line dim" data-t="4200">殿里的灯，一盏一盏熄了。</p>' +
  '<p class="void-line dim" data-t="7600">你的祈愿它都听见了 —— 一句也不会还。</p>' +
  '<p class="void-line" data-t="11200">欲望没有尽头，供奉也是。</p>' +
  '<button class="void-reenter" type="button" data-t="14500">重新进入庙宇</button>' +
  '</div>';

document.body.append(frame, gate, relic, nav, stageTag, voidLayer);

/* ---------- 供奉榜（挂在右轨内） ---------- */
const board = document.createElement('div');
board.id = 'temple-board';
board.innerHTML =
  '<h3><svg viewBox="0 0 24 24"><path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6"/></svg>供奉榜</h3>' +
  '<ol id="temple-board-list"><li class="board-empty">本轮尚无人敬献</li></ol>';
const echoRail = $('#echo');
if (echoRail) echoRail.append(board);
const boardList = $('#temple-board-list');
const offers = [];
function renderBoard() {
  if (!offers.length) return;
  const mine = offers.filter(o => o.me);
  const total = mine.reduce((s, o) => s + o.cost, 0);
  const rows = mine.map(o => o);
  // 模拟香客（明确为单机模拟数据，随真实供奉进度浮现）
  const ghosts = [
    { name: '无名香客·甲', cost: 600, at: 15 },
    { name: '无名香客·乙', cost: 300, at: 35 },
    { name: '无名香客·丙', cost: 800, at: 60 }
  ];
  const sat = Number($('#percent')?.textContent.replace('%', '') || 0);
  const merged = [...rows.map(o => ({ name: '你', cost: o.cost, me: true })),
    ...ghosts.filter(g => sat >= g.at)];
  const agg = {};
  merged.forEach(o => { const k = o.name; agg[k] = agg[k] || { name: k, cost: 0, me: o.me }; agg[k].cost += o.cost; });
  const list = Object.values(agg).sort((a, b) => b.cost - a.cost).slice(0, 5);
  boardList.replaceChildren(...list.map(o => {
    const li = document.createElement('li');
    if (o.me) li.className = 'me';
    const b = document.createElement('b'); b.textContent = o.name;
    const sp = document.createElement('span'); sp.textContent = o.cost.toLocaleString('en-US') + ' 功德';
    li.append(b, sp); return li;
  }));
}

/* ---------- 视频装载（进入相应空间才加载，节省解码） ---------- */
const gateVideo = gate.querySelector('video');
const relicVideo = relic.querySelector('video');
const frameVideo = frame.querySelector('video');
const voidVideo = voidLayer.querySelector('.temple-video');
const voidWhite = voidLayer.querySelector('.void-white');
gateVideo.src = resolve('media/temple/gate-rain.mp4');
gateVideo.play().catch(() => {});

/* ---------- 空间切换 ---------- */
let entered = false;
function setNav(i) {
  nav.querySelectorAll('.tnode').forEach(n => n.classList.toggle('on', Number(n.dataset.i) === i));
}
setNav(0);

let hallOpened = false;
function goHall() {
  if (hallOpened) return; hallOpened = true;
  gate.hidden = true; gateVideo.pause();
  // 过场结束：恢复被暂停的待机投影与 Creepy 背景渲染
  window.templeIntroBusy = false;
  const idle = $('#idle-projection');
  if (idle && idle.paused && !reduce.matches) idle.play().catch(() => {});
  if (typeof window.__creepyResume === 'function') window.__creepyResume();
  // 音效：出喉腔入大殿 —— 一记闷响落定，底床回落，心跳以静息速率起步
  AudioFX.boom(0.55);
  AudioFX.bedLevel(0.42, 3);
  AudioFX.heartbeat(52, 0.32);
  openHall();
}
function enterTemple() {
  if (entered) return; entered = true;
  gate.querySelector('.gate-enter').disabled = true;
  // 音效：入殿重击 + 环境底床渐入（点击手势内启动，满足自动播放策略）
  AudioFX.boom(1);
  AudioFX.startBed();
  AudioFX.bedLevel(0.72, 2.5);
  // 性能：过场被不透明层完全盖住 —— 暂停山门雨视频、待机饕餮投影，
  // 并停掉 Creepy 流体背景的全屏 WebGL 渲染，GPU 全部让给喉腔视频
  window.templeIntroBusy = true;
  gateVideo.pause();
  const idle = $('#idle-projection');
  if (idle) idle.pause();
  // RELIC 过场：全屏播放用户提供的喉腔视频，播完直接进直播大殿
  relic.hidden = false;
  relicVideo.src = resolve('media/temple/intro-throat.mp4');
  relicVideo.play().catch(() => {
    // 自动播放被拒：点画面任意处继续
    relic.addEventListener('click', () => relicVideo.play().catch(() => {}), { once: true });
  });
  root.classList.remove('temple-gate');
  root.classList.add('temple-relic');
  setNav(1);
  gate.classList.add('gone');
  relicVideo.addEventListener('ended', goHall, { once: true });
  relicVideo.addEventListener('error', goHall, { once: true });
  // 兜底：视频 11.6s；加载/解码异常最迟 20s 也进大殿，绝不卡流程
  setTimeout(goHall, 20000);
}
relic.querySelector('.relic-skip').addEventListener('click', e => {
  e.stopPropagation();
  relicVideo.pause();
  goHall();
});
function openHall() {
  root.classList.remove('temple-relic');
  root.classList.add('temple-live');
  root.dataset.templeStage = 'awakening';
  setNav(2);
  frameVideo.src = resolve('media/temple/hall-red.mp4');
  frameVideo.play().catch(() => {});
  relic.classList.add('gone');
  setTimeout(() => { relic.hidden = true; relicVideo.pause(); }, 1800);
  // 香客人数缓慢浮动（模拟）
  const souls = $('#souls');
  if (souls) {
    let n = 1;
    setInterval(() => {
      if (root.classList.contains('blackout')) return;
      n = Math.max(1, Math.min(9, n + (Math.random() < .6 ? 1 : -1)));
      souls.textContent = n + ' 位香客在场';
    }, 9000);
  }
}
gate.querySelector('.gate-enter').addEventListener('click', enterTemple);
gate.querySelector('.gate-skip').addEventListener('click', enterTemple);

/* ---------- 欲望阶段映射 ---------- */
const STAGE = {
  '01': ['awakening', 'DORMANT · 沉睡'],
  '02': ['awakening', 'AWAKENING · 苏醒'],
  '03': ['feeding', 'FEEDING · 进食'],
  '04': ['addiction', 'ADDICTION · 沉溺'],
  '05': ['devouring', 'DEVOURING · 吞噬']
};
const STAGE_FX = {
  awakening: { bed: 0.42, bpm: 52, vol: 0.32 },
  feeding:   { bed: 0.55, bpm: 68, vol: 0.42 },
  addiction: { bed: 0.66, bpm: 88, vol: 0.5 },
  devouring: { bed: 0.8, bpm: 116, vol: 0.6 }
};
let lastStage = '';
addEventListener('temple:cue', e => {
  const m = STAGE[e.detail.id];
  if (!m) return;
  root.dataset.templeStage = m[0];
  stageTag.textContent = m[1];
  // 音效：阶段跃迁 —— 底床推高、心跳加速；沉溺起耳语掠过，吞噬加低频轰鸣
  const fx = STAGE_FX[m[0]];
  if (fx && entered) {
    AudioFX.bedLevel(fx.bed, 3);
    AudioFX.heartbeat(fx.bpm, fx.vol);
    if (m[0] !== lastStage) {
      if (m[0] === 'addiction' || m[0] === 'devouring') AudioFX.whisper();
      if (m[0] === 'devouring') AudioFX.boom(0.7);
    }
  }
  lastStage = m[0];
  // 大殿框景随阶段换素材：进食金殿 -> 沉溺灯笼 -> 吞噬绿眼走廊
  const src = m[0] === 'addiction' ? 'media/temple/hall-lanterns.mp4'
    : m[0] === 'devouring' ? 'media/temple/corridor-eyes.mp4'
    : 'media/temple/hall-red.mp4';
  if (frameVideo.dataset.cur !== src) {
    frameVideo.dataset.cur = src;
    frameVideo.src = resolve(src);
    frameVideo.play().catch(() => {});
  }
});

/* ---------- 供奉事件 ---------- */
addEventListener('temple:offer', e => {
  offers.push({ me: true, cost: e.detail.cost, name: e.detail.name });
  renderBoard();
  // 音效：供品被吸入 —— 吸力上扫；大额供品（≥500）追加闷响
  AudioFX.suck();
  if (e.detail.cost >= 500) setTimeout(() => AudioFX.boom(0.4), 480);
});
// 供奉进度变化也刷新模拟香客上榜
const percentEl = $('#percent');
if (percentEl) new MutationObserver(renderBoard).observe(percentEl, { childList: true, characterData: true, subtree: true });

/* ---------- VOID 终局 ---------- */
let voidTimers = [];
addEventListener('temple:void', () => {
  setNav(3);
  root.classList.remove('temple-live');
  frameVideo.pause();
  // 音效：终局 —— 心跳停、底床抽离，只留一记长钟与残响
  AudioFX.heartStop();
  AudioFX.stopBed(4);
  AudioFX.toll();
  voidLayer.hidden = false;
  voidVideo.src = resolve('media/temple/void-red.mp4');
  voidVideo.play().catch(() => {});
  voidWhite.src = resolve('media/temple/void-white.mp4');
  const lines = voidLayer.querySelectorAll('.void-line,.void-reenter');
  lines.forEach(el => {
    const t = Number(el.dataset.t || 1000);
    voidTimers.push(setTimeout(() => {
      el.classList.add('show');
      if (el.classList.contains('void-line') && t >= 11200) {
        voidLayer.classList.add('white');
        voidWhite.play().catch(() => {});
        voidVideo.pause();
      }
    }, still() ? Math.min(t, 2600) : t));
  });
});
voidLayer.querySelector('.void-reenter').addEventListener('click', () => location.reload());

/* ---------- 与主脚本 force-motion 开关联动 ---------- */
const enableBtn = $('#enable-motion');
if (enableBtn) new MutationObserver(() => {
  root.classList.toggle('temple-still', still());
}).observe(enableBtn, { attributes: true, attributeFilter: ['hidden'] });

/* ---------- 键盘可达性 ---------- */
addEventListener('keydown', e => {
  if (e.key === 'Enter' && !entered && !gate.hidden) enterTemple();
});
})();