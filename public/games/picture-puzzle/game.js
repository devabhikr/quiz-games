/* Build the Picture: an ABC picture puzzle for little kids.
   Pick a letter, drag the 4 pieces into the 2x2 board, the picture is built,
   the monkey cheers, then pop balloons for stars.
   Plain JS, no build step. All art is drawn here or comes from our monkey rig (monkey/*.svg). */
'use strict';

const $ = (s) => document.querySelector(s);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* no storage here */ } },
};
const stage = $('#stage');
const fx = $('#fx');
const ctx = fx.getContext('2d');
const INK = '#4A2A12';
const FONT = "Fredoka, 'Baloo 2', 'Arial Rounded MT Bold', system-ui, sans-serif";

/* ------------------------------------------------------------------ pictures */
const PIC = {
  apple: `
    <path d="M0,-62 C-30,-92 -112,-82 -112,0 C-112,70 -62,118 -24,108 C-10,104 10,104 24,108 C62,118 112,70 112,0 C112,-82 30,-92 0,-62Z" fill="#E8382F" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M34,96 C72,82 100,42 100,0" fill="none" stroke="#B5231C" stroke-width="14" stroke-linecap="round" opacity=".45"/>
    <path d="M-72,-38 C-86,-8 -82,26 -64,48" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="15" stroke-linecap="round"/>
    <path d="M0,-58 C2,-80 8,-98 20,-114" stroke="#6B3A1A" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M12,-88 C30,-122 76,-120 90,-100 C72,-74 30,-70 12,-88Z" fill="#5CC24A" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M20,-90 C42,-96 62,-100 84,-100" stroke="#3E9A33" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  ball: `
    <circle r="105" fill="#FFD93B"/>
    <path d="M0,-105 A105,105 0 0 0 0,105 C-52,60 -52,-60 0,-105Z" fill="#FF4D4D"/>
    <path d="M0,-105 A105,105 0 0 1 0,105 C52,60 52,-60 0,-105Z" fill="#3C8CFF"/>
    <ellipse cx="-48" cy="-50" rx="18" ry="28" transform="rotate(35 -48 -50)" fill="#fff" opacity=".55"/>
    <path d="M0,-105 C-52,-60 -52,60 0,105 M0,-105 C52,-60 52,60 0,105" fill="none" stroke="${INK}" stroke-width="5"/>
    <circle r="105" fill="none" stroke="${INK}" stroke-width="8"/>
    <circle cy="-104" r="11" fill="#fff" stroke="${INK}" stroke-width="5"/>`,
  cat: `
    <path d="M-98,-28 L-84,-118 L-26,-80Z" fill="#F59B2B" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M98,-28 L84,-118 L26,-80Z" fill="#F59B2B" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M-82,-46 L-76,-96 L-44,-74Z" fill="#FF9BB0"/>
    <path d="M82,-46 L76,-96 L44,-74Z" fill="#FF9BB0"/>
    <ellipse cy="10" rx="112" ry="94" fill="#F7A93B" stroke="${INK}" stroke-width="8"/>
    <path d="M-14,-82 L-8,-56 M14,-82 L8,-56 M0,-84 L0,-58" stroke="#D9781A" stroke-width="8" stroke-linecap="round"/>
    <ellipse cy="48" rx="50" ry="34" fill="#FFE6C4"/>
    <ellipse cx="-62" cy="34" rx="16" ry="10" fill="#FF8A8A" opacity=".5"/>
    <ellipse cx="62" cy="34" rx="16" ry="10" fill="#FF8A8A" opacity=".5"/>
    <ellipse cx="-40" cy="-4" rx="16" ry="23" fill="${INK}"/>
    <ellipse cx="40" cy="-4" rx="16" ry="23" fill="${INK}"/>
    <circle cx="-34" cy="-12" r="6" fill="#fff"/><circle cx="46" cy="-12" r="6" fill="#fff"/>
    <path d="M-11,28 L11,28 L0,41Z" fill="#FF7A9A" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M0,41 Q-8,60 -24,53 M0,41 Q8,60 24,53" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M-52,40 L-120,26 M-52,50 L-122,54 M52,40 L120,26 M52,50 L122,54" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
};

/* Letters for this first version. Add more here: each one needs a picture above. */
const ITEMS = [
  { L: 'A', word: 'Apple', pic: 'apple', color: '#FF5A3C', sky: ['#BDE9FF', '#EEF9FF'] },
  { L: 'B', word: 'Ball', pic: 'ball', color: '#3C8CFF', sky: ['#FFE3B8', '#FFF6E6'] },
  { L: 'C', word: 'Cat', pic: 'cat', color: '#FFB020', sky: ['#D9F2C8', '#F4FCEC'] },
];
const SOON = ['D', 'E', 'F'];

/* One 600x600 picture card per letter: big letter (top left), picture (top right), word (bottom).
   The 4 puzzle pieces are the 4 quarters of this card. */
function cardSVG(it) {
  const id = it.L;
  const rest = it.word.slice(1);
  const size = it.word.length > 4 ? 148 : 170;
  return `
  <g id="card-${id}">
    <defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${it.sky[0]}"/><stop offset="1" stop-color="${it.sky[1]}"/></linearGradient></defs>
    <rect width="600" height="600" fill="url(#sky-${id})"/>
    <g fill="#fff" opacity=".9"><ellipse cx="90" cy="300" rx="70" ry="22"/><ellipse cx="125" cy="285" rx="40" ry="26"/>
      <ellipse cx="520" cy="322" rx="64" ry="20"/><ellipse cx="495" cy="308" rx="34" ry="22"/></g>
    <path d="M0,360 Q150,318 310,352 T600,340 L600,600 L0,600Z" fill="#B9E57E"/>
    <path d="M0,410 Q210,378 600,404 L600,600 L0,600Z" fill="#8ED257"/>
    <g fill="#fff"><circle cx="70" cy="575" r="7"/><circle cx="540" cy="580" r="7"/><circle cx="300" cy="586" r="6"/></g>
    <g fill="#FFD93B"><circle cx="70" cy="575" r="3"/><circle cx="540" cy="580" r="3"/><circle cx="300" cy="586" r="2.5"/></g>
    <text x="150" y="262" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="250"
      fill="${it.color}" stroke="${INK}" stroke-width="14" stroke-linejoin="round" paint-order="stroke">${id}</text>
    <g transform="translate(450,170) scale(1.02)">${PIC[it.pic]}</g>
    <text x="300" y="${size > 150 ? 540 : 530}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}"
      stroke="${INK}" stroke-width="12" stroke-linejoin="round" paint-order="stroke"><tspan fill="${it.color}">${id}</tspan><tspan fill="#fff">${rest}</tspan></text>
  </g>`;
}
$('#defs').innerHTML = ITEMS.map(cardSVG).join('');

const QUAD = [[0, 0], [300, 0], [0, 300], [300, 300]];
const useCard = (it, vb) => `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid slice"><use href="#card-${it.L}"/></svg>`;

/* ------------------------------------------------------------------ backgrounds */
function palm(x, y, k) {
  return `<g transform="translate(${x},${y}) scale(${k})">
    <path d="M0,0 C6,-80 -4,-170 18,-250" stroke="#8A5A2B" stroke-width="26" fill="none" stroke-linecap="round"/>
    <path d="M0,0 C6,-80 -4,-170 18,-250" stroke="#A9733A" stroke-width="12" fill="none" stroke-dasharray="10 18" stroke-linecap="round"/>
    <g fill="#3FA34D" stroke="#2D7D38" stroke-width="5" stroke-linejoin="round">
      <path d="M18,-250 C-40,-290 -110,-270 -140,-220 C-90,-250 -40,-250 18,-250Z"/>
      <path d="M18,-250 C70,-300 150,-280 170,-220 C120,-252 70,-256 18,-250Z"/>
      <path d="M18,-250 C-20,-320 -80,-330 -110,-300 C-60,-300 -20,-280 18,-250Z"/>
      <path d="M18,-250 C50,-330 120,-340 140,-300 C90,-300 50,-280 18,-250Z"/>
      <path d="M18,-250 C10,-320 30,-350 40,-352 C40,-320 30,-280 18,-250Z"/></g>
    <g fill="#FFD93B" stroke="${INK}" stroke-width="3"><path d="M4,-236 C-14,-206 -10,-180 4,-170 C0,-192 6,-214 14,-236Z"/><path d="M24,-236 C40,-206 38,-182 24,-170 C28,-192 22,-214 18,-236Z"/></g>
  </g>`;
}
function cloud(x, y, k) {
  return `<g transform="translate(${x},${y}) scale(${k})" fill="#fff"><ellipse rx="90" ry="34"/><ellipse cx="-34" cy="-22" rx="46" ry="38"/><ellipse cx="30" cy="-30" rx="54" ry="46"/></g>`;
}
const SKY = `<defs><linearGradient id="bgSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5BC4F0"/><stop offset=".7" stop-color="#C9EEFF"/></linearGradient></defs>
  <rect width="1280" height="720" fill="url(#bgSky)"/>${cloud(220, 110, 1)}${cloud(760, 80, .8)}${cloud(1120, 150, 1.1)}`;
$('#bgHills').innerHTML = `<svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice">${SKY}
  <path d="M0,430 Q220,330 470,410 T930,380 T1280,400 L1280,720 L0,720Z" fill="#A6DC6A"/>
  ${palm(1170, 560, 1)}${palm(90, 540, .85)}
  <path d="M0,520 Q300,470 640,505 T1280,495 L1280,720 L0,720Z" fill="#7DCB4F"/>
  <path d="M0,610 Q340,580 700,604 T1280,596 L1280,720 L0,720Z" fill="#68B842"/>
  <g fill="#fff" opacity=".8"><circle cx="300" cy="650" r="6"/><circle cx="820" cy="660" r="6"/><circle cx="1010" cy="630" r="5"/><circle cx="520" cy="560" r="5"/></g>
</svg>`;

function house(x, y, w, h, wall, roof, door) {
  return `<g transform="translate(${x},${y})" stroke="${INK}" stroke-width="5" stroke-linejoin="round">
    <rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" fill="${wall}"/>
    <path d="M${-w / 2 - 18},${-h} L0,${-h - w * 0.5} L${w / 2 + 18},${-h}Z" fill="${roof}"/>
    <rect x="${-w / 2 + 16}" y="${-h + 24}" width="${w * 0.26}" height="${w * 0.26}" fill="#BFEAFF"/>
    <rect x="${w / 2 - 16 - w * 0.26}" y="${-h + 24}" width="${w * 0.26}" height="${w * 0.26}" fill="#BFEAFF"/>
    <rect x="-16" y="-52" width="32" height="52" rx="14" fill="${door}"/></g>`;
}
$('#bgTown').innerHTML = `<svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice">${SKY}
  <path d="M0,450 Q260,380 560,430 T1280,410 L1280,720 L0,720Z" fill="#A6DC6A"/>
  ${house(380, 540, 150, 130, '#FFD3E0', '#E8504A', '#8A5430')}
  ${house(640, 530, 190, 170, '#FFF1B8', '#3C8CFF', '#5CC24A')}
  ${house(890, 545, 140, 120, '#C9F0D8', '#FF9F1C', '#8A5430')}
  ${palm(1160, 580, .9)}${palm(120, 570, .8)}
  <path d="M0,560 Q320,520 640,548 T1280,540 L1280,720 L0,720Z" fill="#7DCB4F"/>
  <path d="M470,720 Q600,600 640,560 Q680,600 810,720Z" fill="#F2D49B" opacity=".9"/>
</svg>`;

/* ------------------------------------------------------------------ stage + layout */
let SW = 1280, SH = 720, scale = 1, portrait = false, screen = 'menu';
const LAY = {
  land: {
    board: { x: 420, y: 70, s: 540 }, tray: { x: 1010, y: 34, w: 240, h: 652 }, piece: 150,
    trayAt: (i) => ({ x: 1130, y: 115 + i * 163 }),
    monkey: { menu: [20, 250, 400, 440], game: [0, 250, 410, 450], reward: [40, 290, 410, 410] },
    bubble: { menu: [70, 170], game: [40, 160], reward: [330, 260] },
    label: [690, 640], next: [1070, 300],
  },
  port: {
    board: { x: 60, y: 150, s: 600 }, tray: { x: 24, y: 790, w: 672, h: 190 }, piece: 145,
    trayAt: (i) => ({ x: 24 + 84 + i * 168, y: 885 }),
    monkey: { menu: [-10, 900, 380, 380], game: [-10, 935, 340, 340], reward: [170, 870, 380, 380] },
    bubble: { menu: [300, 990], game: [290, 1030], reward: [60, 790] },
    label: [360, 850], next: [300, 810],
  },
};
const lay = () => (portrait ? LAY.port : LAY.land);
const tile = () => (lay().board.s - 12) / 2; // board border is 6px each side

function box(el, x, y, w, h) {
  el.style.left = x + 'px'; el.style.top = y + 'px';
  if (w != null) { el.style.width = w + 'px'; el.style.height = (h ?? w) + 'px'; }
}
function fit() {
  portrait = innerHeight > innerWidth * 1.05;
  SW = portrait ? 720 : 1280; SH = portrait ? 1280 : 720;
  stage.style.width = SW + 'px'; stage.style.height = SH + 'px';
  scale = Math.min(innerWidth / SW, innerHeight / SH);
  stage.style.transform = `translate(-50%,-50%) scale(${scale})`;
  stage.classList.toggle('portrait', portrait);
  const r = Math.min(2, (devicePixelRatio || 1) * scale);
  fx.width = Math.round(SW * r); fx.height = Math.round(SH * r);
  ctx.setTransform(r, 0, 0, r, 0, 0);
  placeAll();
}
function toStage(e) {
  const r = stage.getBoundingClientRect();
  return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
}
function placeAll() {
  const L = lay();
  const m = L.monkey[screen];
  box(monkeyEl, m[0], m[1], m[2], m[3]);
  if (bubbleEl.dataset.on) { const b = L.bubble[screen]; box(bubbleEl, b[0], b[1]); }
  if (screen === 'game' && G) {
    box($('#board'), L.board.x, L.board.y, L.board.s);
    G.slots.forEach((s, q) => { const p = slotXY(q); box(s, p.x - L.board.x - 6, p.y - L.board.y - 6, tile()); });
    box($('#tray'), L.tray.x, L.tray.y, L.tray.w, L.tray.h);
    G.pieces.forEach(placePiece);
    box($('#label'), L.label[0], L.label[1]);
    $('#label').style.transform = 'translateX(-50%)';
    box($('#nextBtn'), L.next[0], L.next[1]);
  }
}

/* ------------------------------------------------------------------ sound + voice */
let soundOn = store.get('pp-sound') !== 'off';
let ac = null;
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(f1, f2, dur, type = 'sine', vol = 0.25, delay = 0) {
  if (!soundOn) return;
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.25, hp = 1200) {
  if (!soundOn) return;
  const a = audio(); if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
const sfx = {
  tap: () => tone(600, 900, 0.08, 'triangle', 0.18),
  pick: () => tone(420, 640, 0.1, 'sine', 0.2),
  snap: () => { tone(520, 1040, 0.09, 'square', 0.1); tone(1040, 1560, 0.12, 'sine', 0.18, 0.06); },
  boing: () => { tone(320, 140, 0.32, 'sine', 0.28); tone(330, 150, 0.3, 'triangle', 0.08, 0.02); },
  pop: () => { noise(0.12, 0.35, 900); tone(900, 200, 0.1, 'triangle', 0.15); },
  star: () => [1047, 1319, 1568].forEach((f, i) => tone(f, f * 1.01, 0.18, 'sine', 0.16, i * 0.06)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, i === 5 ? 0.5 : 0.16, 'triangle', 0.2, i * 0.12)),
};

let voice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /en-US/i.test(v.lang) && /female|samantha|google us/i.test(v.name)) ||
    vs.find((v) => /en-US/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

/* Show a speech bubble, say it aloud, and move the monkey's mouth while it talks. */
let talkTimer = 0, bubbleTimer = 0;
function say(text, ms = 2600, speakIt = text) {
  bubbleEl.textContent = text; bubbleEl.dataset.on = '1';
  bubbleEl.classList.remove('hidden'); bubbleEl.style.animation = 'none'; void bubbleEl.offsetWidth; bubbleEl.style.animation = '';
  const b = lay().bubble[screen]; box(bubbleEl, b[0], b[1]);
  clearTimeout(bubbleTimer); bubbleTimer = setTimeout(hideBubble, ms);
  const base = monkey.pose;
  const flap = (dur) => {
    clearInterval(talkTimer); let n = 0;
    talkTimer = setInterval(() => { n++; if (!monkey.busy) monkey.set(n % 2 ? 'talk' : n % 4 === 2 ? 'talk2' : base === 'talk' ? 'idle' : base); }, 130);
    setTimeout(() => { clearInterval(talkTimer); if (!monkey.busy) monkey.set('idle'); }, dur);
  };
  if (soundOn && voice !== undefined && 'speechSynthesis' in window && speakIt) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(speakIt);
    if (voice) u.voice = voice;
    u.lang = 'en-US'; u.rate = 0.9; u.pitch = 1.35;
    u.onstart = () => flap(8000);
    u.onend = () => { clearInterval(talkTimer); if (!monkey.busy) monkey.set('idle'); };
    speechSynthesis.speak(u);
    setTimeout(() => { if (!speechSynthesis.speaking) flap(Math.min(ms, 1400)); }, 500);
  } else flap(Math.min(ms, 1400));
}
function hideBubble() { bubbleEl.classList.add('hidden'); delete bubbleEl.dataset.on; }

/* ------------------------------------------------------------------ monkey */
const monkeyEl = $('#monkey');
const bubbleEl = $('#bubble');
const POSES = ['idle', 'blink', 'talk', 'talk2', 'point', 'cheer', 'clapOpen', 'clapShut', 'wave'];
monkeyEl.innerHTML = '<div class="bob">' + POSES.map((p) => `<img alt="" draggable="false" data-p="${p}" src="monkey/${p}.svg">`).join('') + '</div>';
const monkey = {
  pose: 'idle', busy: false, loop: 0,
  set(p) { this.pose = p; monkeyEl.querySelectorAll('img').forEach((i) => i.classList.toggle('on', i.dataset.p === p)); },
  anim(cls) { monkeyEl.classList.remove(cls); void monkeyEl.offsetWidth; monkeyEl.classList.add(cls); setTimeout(() => monkeyEl.classList.remove(cls), 600); },
  clap(times = 4, then = 'idle') {
    clearInterval(this.loop); this.busy = true; let n = 0;
    this.loop = setInterval(() => {
      this.set(n % 2 ? 'clapShut' : 'clapOpen'); n++;
      if (n > times * 2) { clearInterval(this.loop); this.busy = false; this.set(then); }
    }, 170);
  },
  party(ms) { // cheer, clap, cheer...
    clearInterval(this.loop); this.busy = true; let n = 0; const end = performance.now() + ms;
    this.loop = setInterval(() => {
      const k = n % 10; n++;
      this.set(k < 4 ? 'cheer' : k % 2 ? 'clapShut' : 'clapOpen');
      if (k === 0) this.anim('hop');
      if (performance.now() > end) { clearInterval(this.loop); this.busy = false; this.set('cheer'); }
    }, 180);
  },
  stop() { clearInterval(this.loop); this.busy = false; },
};
monkey.set('idle');
setInterval(() => { // blink now and then
  if (monkey.busy || monkey.pose !== 'idle') return;
  monkey.set('blink'); setTimeout(() => { if (monkey.pose === 'blink') monkey.set('idle'); }, 140);
}, 3200);

/* ------------------------------------------------------------------ particles (confetti, sparkles, pops) */
let parts = [], raf = 0;
const COLORS = ['#FF5A3C', '#FFD93B', '#3C8CFF', '#4CC75A', '#FF7AC6', '#A06BFF', '#FF9F1C'];
function starPath(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
}
function burst(x, y, n, opt = {}) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = (opt.speed || 6) * (0.4 + Math.random());
    parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opt.up || 0), g: opt.g ?? 0.18,
      life: 1, decay: 0.012 + Math.random() * 0.012, r: (opt.size || 8) * (0.6 + Math.random() * 0.8),
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: opt.color || COLORS[(Math.random() * COLORS.length) | 0],
      kind: opt.kind || 'rect',
    });
  }
  if (!raf) raf = requestAnimationFrame(tick);
}
function rain(n) {
  for (let i = 0; i < n; i++) {
    parts.push({
      x: Math.random() * SW, y: -20 - Math.random() * SH * 0.6, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, g: 0.04,
      life: 1, decay: 0.004, r: 7 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25,
      c: COLORS[(Math.random() * COLORS.length) | 0], kind: Math.random() < 0.2 ? 'star' : 'rect',
    });
  }
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  ctx.clearRect(0, 0, SW, SH);
  parts = parts.filter((p) => p.life > 0 && p.y < SH + 40);
  for (const p of parts) {
    p.vy += p.g; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6)); ctx.fillStyle = p.c;
    if (p.kind === 'star') { starPath(ctx, p.x, p.y, p.r); ctx.fill(); }
    else if (p.kind === 'dot') { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.6, 0, 7); ctx.fill(); }
    else { ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 2)); ctx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * 0.66); }
    ctx.restore();
  }
  raf = parts.length ? requestAnimationFrame(tick) : 0;
  if (!raf) ctx.clearRect(0, 0, SW, SH);
}

/* ------------------------------------------------------------------ screens */
function show(name) {
  screen = name;
  ['menu', 'game', 'reward'].forEach((s) => $('#' + s).classList.toggle('hidden', s !== name));
  $('#bgHills').classList.toggle('hidden', name === 'reward');
  $('#bgTown').classList.toggle('hidden', name !== 'reward');
  $('#homeBtn').classList.toggle('hidden', name === 'menu');
  hideBubble();
  placeAll();
}

const done = () => JSON.parse(store.get('pp-done') || '{}');
function buildMenu() {
  const d = done();
  $('#cards').innerHTML = ITEMS.map((it, i) => `
    <button class="card" data-i="${i}" style="animation-delay:${i * 0.08}s">
      ${useCard(it, '0 0 600 600')}
      <div class="name">${it.L} - ${it.word}</div>
      ${d[it.L] ? '<div class="done">&#11088;</div>' : ''}
    </button>`).join('') +
    SOON.map((l, i) => `<div class="card soon" style="animation-delay:${(i + 3) * 0.08}s"><div class="letter">${l}</div><div class="name">Coming soon</div></div>`).join('');
  $('#cards').querySelectorAll('.card[data-i]').forEach((c) => c.addEventListener('click', () => { sfx.tap(); startGame(+c.dataset.i); }));
}
function goMenu() {
  stopBalloons(); monkey.stop(); buildMenu(); show('menu'); monkey.set('wave');
  setTimeout(() => { if (screen === 'menu') monkey.set('idle'); }, 1500);
}

/* ------------------------------------------------------------------ puzzle */
let G = null, drag = null;
function slotXY(q) {
  const L = lay(), t = tile();
  return { x: L.board.x + 6 + (q % 2) * t, y: L.board.y + 6 + Math.floor(q / 2) * t };
}
function placePiece(p) {
  if (p === drag?.p) return;
  if (p.placed) { const s = slotXY(p.q); box(p.el, s.x, s.y, tile()); return; }
  const L = lay(), c = L.trayAt(p.home), s = L.piece;
  box(p.el, c.x - s / 2, c.y - s / 2, s);
}
function shuffledHomes() {
  for (;;) {
    const h = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    if (h.filter((v, i) => v === i).length <= 1) return h;
  }
}
function startGame(i) {
  monkey.stop(); parts = [];
  const it = ITEMS[i];
  document.querySelectorAll('#game .piece').forEach((e) => e.remove());
  const board = $('#board'); board.className = ''; board.innerHTML = '';
  $('#tray').className = ''; $('#label').classList.add('hidden'); $('#nextBtn').classList.add('hidden');
  const slots = [0, 1, 2, 3].map(() => { const s = document.createElement('div'); s.className = 'slot'; board.appendChild(s); return s; });
  const homes = shuffledHomes();
  G = { i, it, slots, pieces: [], count: 0, busy: false };
  show('game');
  homes.forEach((home, q) => {
    const el = document.createElement('div');
    el.className = 'piece enter';
    el.innerHTML = useCard(it, `${QUAD[q][0]} ${QUAD[q][1]} 300 300`);
    el.style.animationDelay = (0.25 + home * 0.12) + 's';
    $('#game').appendChild(el);
    const p = { q, home, el, placed: false };
    G.pieces.push(p); placePiece(p); wireDrag(p);
    setTimeout(() => el.classList.remove('enter'), 1200);
  });
  monkey.set('point');
  setTimeout(() => say(`Let's build ${it.L}!`, 2400, `Let's build the picture! ${it.L}!`), 350);
}

function wireDrag(p) {
  const el = p.el;
  el.addEventListener('pointerdown', (e) => {
    if (p.placed || G.busy || drag) return;
    e.preventDefault(); audio();
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    drag = { p, id: e.pointerId };
    el.classList.remove('enter', 'nope'); el.classList.add('drag');
    const pt = toStage(e), t = tile();
    box(el, pt.x - t / 2, pt.y - t / 2, t);
    G.slots[p.q].classList.add('hint');
    sfx.pick();
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || drag.p !== p || e.pointerId !== drag.id) return;
    const pt = toStage(e), t = tile();
    box(el, pt.x - t / 2, pt.y - t / 2);
  });
  const end = (e) => {
    if (!drag || drag.p !== p || e.pointerId !== drag.id) return;
    drag = null;
    G.slots[p.q].classList.remove('hint');
    const t = tile();
    const cx = parseFloat(el.style.left) + t / 2, cy = parseFloat(el.style.top) + t / 2;
    const s = slotXY(p.q), m = t * 0.35;
    el.classList.remove('drag'); void el.offsetWidth;
    if (e.type !== 'pointercancel' && cx > s.x - m && cx < s.x + t + m && cy > s.y - m && cy < s.y + t + m) placed(p);
    else missed(p, cx, cy);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

function placed(p) {
  p.placed = true; G.count++;
  p.el.classList.add('placed', 'q' + p.q, 'snap');
  placePiece(p);
  const s = slotXY(p.q), t = tile();
  sfx.snap();
  burst(s.x + t / 2, s.y + t / 2, 26, { kind: 'star', color: '#FFD93B', size: 12, speed: 7, g: 0.05 });
  burst(s.x + t / 2, s.y + t / 2, 10, { kind: 'dot', color: '#fff', size: 9, speed: 5, g: 0.02 });
  if (G.count === 4) { setTimeout(complete, 420); return; }
  monkey.clap(2, 'point'); monkey.anim('hop');
  const words = ['Yay!', 'Good job!', 'Great!', 'Super!'];
  if (G.count === 2) say(words[(Math.random() * words.length) | 0], 1300);
}
function missed(p, cx, cy) {
  // Did it land on another slot? Then it's the wrong place; otherwise it just goes back.
  const L = lay(), b = L.board;
  const onBoard = cx > b.x && cx < b.x + b.s && cy > b.y && cy < b.y + b.s;
  placePiece(p);
  if (onBoard) {
    sfx.boing(); p.el.classList.add('nope'); setTimeout(() => p.el.classList.remove('nope'), 450);
    monkey.anim('shake'); say('Oops! Try another spot.', 1800);
  }
}

function complete() {
  G.busy = true;
  const it = G.it, L = lay(), b = L.board;
  $('#board').classList.add('done');
  $('#tray').classList.add('empty');
  G.pieces.forEach((p) => { p.el.classList.remove('snap'); p.el.classList.add('win'); });
  sfx.win();
  burst(b.x + b.s / 2, b.y + b.s / 2, 90, { speed: 13, up: 4, size: 12 });
  rain(120);
  monkey.party(3200);
  const lab = $('#label');
  lab.style.setProperty('--c', it.color);
  lab.innerHTML = `<b>${it.L}</b> is for <b>${it.L}</b>${it.word.slice(1)}`;
  lab.classList.remove('hidden');
  placeAll();
  setTimeout(() => say(`${it.L} is for ${it.word}!`, 3000, `${it.L}! ${it.L} is for ${it.word}!`), 500);
  const d = done(); d[it.L] = 1; store.set('pp-done', JSON.stringify(d));
  setTimeout(() => { if (screen === 'game') { lab.classList.add('hidden'); $('#nextBtn').classList.remove('hidden'); } }, 3600);
}

/* ------------------------------------------------------------------ balloon reward */
let balloons = [], bRaf = 0, bSpawn = 0, stars = 0, spawned = 0;
const B_TOTAL = 14;
function balloonSVG(c, kind) {
  let mark = '';
  if (kind === 'star') {
    let pts = '';
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 12 : 27; pts += `${(60 + Math.cos(a) * r).toFixed(1)},${(64 + Math.sin(a) * r).toFixed(1)} `; }
    mark = `<circle cx="60" cy="64" r="34" fill="#fff" opacity=".9"/><polygon points="${pts}" fill="#FFC800" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  } else if (kind === 'face') {
    mark = `<circle cx="46" cy="58" r="6" fill="${INK}"/><circle cx="74" cy="58" r="6" fill="${INK}"/><path d="M44,76 Q60,92 76,76" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 120 180">
    <path d="M60,132 C44,150 76,160 60,180" stroke="#5A5A5A" stroke-width="2.5" fill="none"/>
    <path d="M60,4 C92,4 114,30 114,62 C114,98 86,124 60,126 C34,124 6,98 6,62 C6,30 28,4 60,4Z" fill="${c}" stroke="rgba(0,0,0,.25)" stroke-width="3"/>
    <path d="M53,124 L67,124 L64,134 L56,134Z" fill="${c}" stroke="rgba(0,0,0,.25)" stroke-width="2"/>
    <ellipse cx="36" cy="38" rx="10" ry="18" transform="rotate(25 36 38)" fill="#fff" opacity=".5"/>${mark}</svg>`;
}
function spawnBalloon() {
  if (spawned >= B_TOTAL) return;
  spawned++;
  const c = COLORS[(Math.random() * COLORS.length) | 0];
  const kind = spawned % 3 === 1 ? 'star' : Math.random() < 0.35 ? 'face' : 'plain';
  const el = document.createElement('div');
  el.className = 'balloon'; el.innerHTML = balloonSVG(c, kind);
  $('#balloons').appendChild(el);
  const b = { el, c, kind, x: 120 + Math.random() * (SW - 360), y: SH + 20, vy: 1.4 + Math.random() * 1.1, ph: Math.random() * 6, k: 0.85 + Math.random() * 0.35, popped: false };
  el.style.transform = `scale(${b.k})`;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); popBalloon(b); });
  balloons.push(b);
}
function popBalloon(b) {
  if (b.popped) return;
  b.popped = true; audio(); sfx.pop();
  const cx = b.x + 60, cy = b.y + 64 * b.k;
  burst(cx, cy, 22, { color: b.c, speed: 7, size: 10 });
  if (b.kind === 'star') {
    stars++; sfx.star(); $('#starCount span').textContent = stars;
    const sc = $('#starCount'); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump');
    burst(cx, cy, 14, { kind: 'star', color: '#FFC800', size: 14, speed: 6, g: 0.05 });
    monkey.clap(2, 'cheer');
  }
  b.el.remove();
}
function bTick() {
  for (const b of balloons) {
    if (b.popped) continue;
    b.y -= b.vy; b.ph += 0.03;
    b.el.style.left = (b.x + Math.sin(b.ph) * 18) + 'px'; b.el.style.top = b.y + 'px';
    if (b.y < -200) { b.popped = true; b.el.remove(); }
  }
  balloons = balloons.filter((b) => !b.popped);
  if (spawned >= B_TOTAL && !balloons.length) { bRaf = 0; rewardDone(); return; }
  bRaf = requestAnimationFrame(bTick);
}
function startReward() {
  stopBalloons();
  stars = 0; spawned = 0; $('#starCount span').textContent = '0';
  $('#rewardBtns').classList.add('hidden');
  $('#againBtn').innerHTML = G && G.i + 1 < ITEMS.length ? `Next: ${ITEMS[G.i + 1].L} &#9654;` : 'All letters &#9654;';
  show('reward');
  monkey.set('cheer'); monkey.anim('hop');
  say('Pop the balloons!', 2200);
  for (let i = 0; i < 3; i++) setTimeout(spawnBalloon, i * 250);
  bSpawn = setInterval(() => { if (spawned < B_TOTAL) spawnBalloon(); else clearInterval(bSpawn); }, 650);
  bRaf = requestAnimationFrame(bTick);
  setTimeout(() => { if (screen === 'reward') $('#rewardBtns').classList.remove('hidden'); }, 6000);
}
function rewardDone() {
  $('#rewardBtns').classList.remove('hidden');
  monkey.party(1600);
  say(stars ? `You got ${stars} star${stars > 1 ? 's' : ''}!` : 'Well done!', 2600);
}
function stopBalloons() {
  cancelAnimationFrame(bRaf); bRaf = 0; clearInterval(bSpawn);
  balloons.forEach((b) => b.el.remove()); balloons = [];
}

/* ------------------------------------------------------------------ buttons */
$('#nextBtn').addEventListener('click', () => { sfx.tap(); startReward(); });
$('#againBtn').addEventListener('click', () => {
  sfx.tap(); stopBalloons();
  const n = G ? G.i + 1 : 0;
  if (n < ITEMS.length) startGame(n); else goMenu();
});
$('#lettersBtn').addEventListener('click', () => { sfx.tap(); goMenu(); });
$('#homeBtn').addEventListener('click', () => { sfx.tap(); if ('speechSynthesis' in window) speechSynthesis.cancel(); goMenu(); });
const soundBtn = $('#soundBtn');
function paintSound() { soundBtn.classList.toggle('off', !soundOn); soundBtn.innerHTML = soundOn ? '&#128266;' : '&#128263;'; }
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn; store.set('pp-sound', soundOn ? 'on' : 'off');
  if (!soundOn && 'speechSynthesis' in window) speechSynthesis.cancel();
  paintSound(); sfx.tap();
});
paintSound();
$('#fullBtn').addEventListener('click', async () => {
  sfx.tap();
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      try { await window.screen.orientation.lock('landscape'); } catch (_) { /* not on this phone */ }
    } else await document.exitFullscreen();
  } catch (_) { /* full screen not allowed here */ }
});
if (!document.documentElement.requestFullscreen) $('#fullBtn').classList.add('hidden');

addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 200));
document.addEventListener('contextmenu', (e) => e.preventDefault());

buildMenu();
fit();
goMenu();
setTimeout(() => say('Hi! Pick a letter!', 2600, ''), 600);
