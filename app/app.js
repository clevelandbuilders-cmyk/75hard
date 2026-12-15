/* 75 HARD — unified app (v3).
 * One file of plain JavaScript, no build step. Data lives in localStorage (records with
 * per-record timestamps so they can be merged), photos in IndexedDB on the device only,
 * optional two-way sync to a Google Sheet through backend/Code.gs.
 */
(() => {
'use strict';
const D = window.DATA;
const VERSION = '3.0.0';
const KEY = 'h75_v3';

/* ============================== helpers ============================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ds = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const diffD = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Date.now();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmtT = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(s); };
const fmtDate = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => pd(s).toLocaleDateString(undefined, o);
const today = () => ds();
const WK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const WKN = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const fmtNum = n => (Math.round(n * 10) / 10).toLocaleString();
const OUTDOOR_ACTS = ['Running', 'Cycling', 'Walking', 'Hiking', 'Soccer', 'Tennis', 'Basketball'];
const ICON = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg>',
  train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/></svg>',
  fuel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v8a3 3 0 0 0 3 3v7M7 3v6M10 3v8a3 3 0 0 1-3 3"/><path d="M17 21V3c-2 1-3 4-3 8h3"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
};

/* ============================== state ============================== */
function mkProfile(id, name, color, program, start) {
  const n = D.nutrition[program] || D.nutrition.dan;
  return { id, name, color, program, start, attempts: [], targets: { kcal: n.kcal, p: n.p, c: n.c, f: n.f },
    water: 128, pages: 10, minutes: 45, stretchAM: true, stretchPM: true, strict: true, ack: {}, u: now() };
}
function defaults() {
  const t = today();
  return {
    v: 3,
    // u: 0 so a brand-new phone never overrides real profile data coming from sync
    profiles: { dan: Object.assign(mkProfile('dan', 'Dan', '#e63946', 'dan', t), { u: 0 }), carrie: Object.assign(mkProfile('carrie', 'Carrie', '#f4a261', 'carrie', t), { u: 0 }) },
    order: ['dan', 'carrie'],
    days: {}, sessions: {},
    grocery: { id: 'grocery', checked: {}, custom: [], u: 0 },
    active: {},
    settings: { active: 'dan', sound: true, voice: true, haptics: true, rest: 60, syncUrl: '', syncToken: '', cursor: 0, lastPush: 0, lastSync: 0, device: uid() },
    onboarded: false
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { S = null; }
if (!S || S.v !== 3) S = defaults();
S.settings = Object.assign(defaults().settings, S.settings);
S.order = (S.order || Object.keys(S.profiles)).filter(id => S.profiles[id]);
Object.keys(S.profiles).forEach(id => { if (!S.order.includes(id)) S.order.push(id); });

let saveT = null, syncT = null;
function save(opts = {}) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Storage is full — export a backup in More'); }
  if (!opts.noSync && S.settings.syncUrl) { clearTimeout(syncT); syncT = setTimeout(() => sync(), 3000); }
}
const touch = r => { r.u = now(); return r; };

/* ============================== UI state ============================== */
const UI = {
  tab: 'today', date: today(), fuel: 'plan', rfilter: 'all', rsearch: '', gfilter: 'all',
  rest: null, exTimer: null, stretch: null, rtimers: {}, rserv: {}, statsRange: 'attempt'
};
const P = () => S.profiles[S.settings.active] || S.profiles[S.order[0]];

/* ============================== domain ============================== */
function dayRec(pid, date, create) {
  const k = pid + '|' + date;
  let r = S.days[k];
  if (!r && create) r = S.days[k] = { id: k, pid, date, water: 0, pages: 0, book: '', diet: null, photo: false, manual: {}, weight: '', sleep: '', mood: 0, energy: 0, notes: '', u: now() };
  return r;
}
const sessList = () => Object.values(S.sessions).filter(s => !s.del);
const sessionsOn = (pid, date) => sessList().filter(s => s.pid === pid && s.date === date).sort((a, b) => a.start - b.start);
function activeMs(s) {
  if (s.manualMin != null) return s.manualMin * 60000;
  const end = s.end || s.pausedAt || now();
  return Math.max(0, end - s.start - (s.pausedMs || 0));
}
const mins = s => Math.floor(activeMs(s) / 60000);
const dayNum = (p, date) => diffD(p.start, date) + 1;
/** day number within whichever attempt the date belongs to (for history/exports) */
function attemptDay(p, date) {
  if (date >= p.start) return dayNum(p, date);
  const a = (p.attempts || []).find(x => date >= x.start && date <= x.end);
  return a ? diffD(a.start, date) + 1 : '';
}
const isWorkout = s => s.kind !== 'stretch';

function tasksFor(p, date) {
  const d = dayRec(p.id, date) || {};
  const ss = sessionsOn(p.id, date);
  const q = ss.filter(s => isWorkout(s) && s.end && mins(s) >= p.minutes);
  const outdoorQ = q.filter(s => s.outdoor);
  // pick an outdoor session for workout 2 when possible
  let w1 = null, w2 = null;
  if (q.length >= 2) { w2 = outdoorQ[outdoorQ.length - 1] || null; w1 = q.find(s => s !== w2) || null; if (!w2) { w1 = q[0]; } }
  else w1 = q[0] || null;
  const st = k => ss.find(s => s.kind === 'stretch' && s.end && s.routine === k);
  const wInfo = s => s ? `${s.title} · ${mins(s)} min${s.outdoor ? ' · outdoor' : ''}` : '';
  const T = [
    { k: 'w1', t: 'Workout 1', s: `${p.minutes} min, any setting`, auto: !!w1, info: wInfo(w1), ic: '🏋️' },
    { k: 'w2', t: 'Workout 2 · outdoors', s: `${p.minutes} min, must be outside`, auto: !!w2, info: w2 ? wInfo(w2) : (q.length >= 2 ? 'Two workouts logged, but neither was outdoors' : ''), ic: '🌲' },
    { k: 'diet', t: 'Diet · no alcohol', s: 'Stuck to the plan, no cheat meals', auto: d.diet === true, ic: '🥗' },
    { k: 'water', t: 'Gallon of water', s: `${d.water || 0} / ${p.water} oz`, auto: (d.water || 0) >= p.water, ic: '💧' },
    { k: 'read', t: `Read ${p.pages} pages`, s: `${d.pages || 0} / ${p.pages} pages${d.book ? ' · ' + d.book : ''}`, auto: (d.pages || 0) >= p.pages, ic: '📖' },
    { k: 'photo', t: 'Progress photo', s: d.photo ? 'Saved on this device' : 'Same pose, same spot', auto: !!d.photo, ic: '📸' }
  ];
  if (p.stretchAM) T.push({ k: 'am', t: 'Morning stretch', s: 'Your extra task', auto: !!st('morning'), extra: true, ic: '🌅' });
  if (p.stretchPM) T.push({ k: 'pm', t: 'Evening stretch', s: 'Your extra task', auto: !!st('evening'), extra: true, ic: '🌙' });
  T.forEach(x => { const m = d.manual ? d.manual[x.k] : undefined; x.manual = m !== undefined; x.done = m !== undefined ? m : x.auto; });
  return T;
}
function dayStatus(p, date) {
  const t = today();
  if (date > t) return 'future';
  const T = tasksFor(p, date).filter(x => !x.extra);
  const n = T.filter(x => x.done).length;
  if (n === T.length) return 'done';
  if (date === t) return n ? 'part' : 'open';
  return 'miss';
}
function streak(p) {
  let n = 0, d = today();
  if (dayStatus(p, d) !== 'done') d = addD(d, -1);
  while (d >= p.start && dayStatus(p, d) === 'done') { n++; d = addD(d, -1); }
  return n;
}
function firstMiss(p) {
  const t = today();
  for (let d = p.start; d < t; d = addD(d, 1)) {
    if (dayNum(p, d) > 75) break;
    if (dayStatus(p, d) === 'miss' && !(p.ack && p.ack[d])) return d;
  }
  return null;
}
function lastFor(pid, name, excludeId) {
  const list = sessList().filter(s => s.pid === pid && s.end && s.id !== excludeId && s.items).sort((a, b) => b.start - a.start);
  for (const s of list) {
    const it = s.items.find(i => i.name === name);
    if (it && it.sets.some(x => x.done)) return { date: s.date, sets: it.sets.filter(x => x.done) };
  }
  return null;
}
function parseDur(reps) {
  const m = String(reps).match(/(\d+(?:\.\d+)?)\s*(min|sec|s\b)/i);
  if (!m) return 0;
  return /min/i.test(m[2]) ? Math.round(+m[1] * 60) : Math.round(+m[1]);
}

/* ============================== feedback ============================== */
let actx = null;
function unlockAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); }
function beep(times = 1, freq = 880) {
  if (!S.settings.sound || !actx) return;
  for (let i = 0; i < times; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.22;
    o.frequency.value = freq; o.type = 'sine'; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.start(t); o.stop(t + 0.2);
  }
}
function buzz(p = 120) { if (S.settings.haptics && navigator.vibrate) navigator.vibrate(p); }
function say(t) {
  if (!S.settings.voice || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.02; speechSynthesis.speak(u); } catch (e) {}
}
let toastT;
function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2600);
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) {}
}

/* ============================== photos (IndexedDB) ============================== */
const PhotoDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('h75_photos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode); const st = t.objectStore('photos'); const out = fn(st); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); },
  put(rec) { return this.tx('readwrite', st => st.put(rec)); },
  del(id) { return this.tx('readwrite', st => st.delete(id)); },
  async all(pid) { const db = await this.open(); return new Promise(res => { const out = []; const c = db.transaction('photos').objectStore('photos').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { if (!pid || cur.value.pid === pid) out.push(cur.value); cur.continue(); } else res(out.sort((a, b) => a.date < b.date ? -1 : 1)); }; c.onerror = () => res(out); }); }
};
const urlCache = new Map();
const blobUrl = rec => { if (!urlCache.has(rec.id)) urlCache.set(rec.id, URL.createObjectURL(rec.blob)); return urlCache.get(rec.id); };
function compress(file, max = 1280) {
  return new Promise((res, rej) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not read that image')); };
    img.src = u;
  });
}
function pickPhoto(date) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'user');
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const blob = await compress(f); const p = P(); const id = p.id + '|' + date;
      if (urlCache.has(id)) { URL.revokeObjectURL(urlCache.get(id)); urlCache.delete(id); }
      await PhotoDB.put({ id, pid: p.id, date, blob, ts: now() });
      const d = touch(dayRec(p.id, date, true)); d.photo = true; save(); render(); toast('Photo saved on this device');
    } catch (e) { toast(e.message || 'Photo failed'); }
  };
  inp.click();
}

/* ============================== sheet (modal) ============================== */
function sheet(html, opts = {}) {
  const L = $('#layer');
  L.innerHTML = `<div class="scrim" data-a="closeSheet" data-self="1"><div class="sheet" role="dialog" aria-modal="true">${opts.nograb ? '' : '<div class="grab"></div>'}${html}</div></div>`;
  const f = $('.sheet [autofocus]', L); if (f) setTimeout(() => f.focus(), 50);
}
function closeSheet() { $('#layer').innerHTML = ''; }
const sheetOpen = () => !!$('#layer .scrim');

/* ============================== render: chrome ============================== */
function renderChrome() {
  $('#who').innerHTML = S.order.map(id => { const p = S.profiles[id]; return `<button class="${id === S.settings.active ? 'on' : ''}" style="--pc:${esc(p.color)}" data-a="who" data-id="${esc(id)}">${esc(p.name)}</button>`; }).join('');
  const live = !!S.active[P().id] || !!UI.stretch;
  const tabs = [['today', 'Today'], ['train', 'Train'], ['fuel', 'Fuel'], ['stats', 'Progress'], ['more', 'More']];
  $('#nav').innerHTML = tabs.map(([k, l]) => `<button class="${UI.tab === k ? 'on' : ''} ${k === 'train' && live ? 'live' : ''}" data-a="tab" data-t="${k}" aria-label="${l}">${ICON[k]}<span>${l}</span></button>`).join('');
  document.documentElement.style.setProperty('--acc', P().color || '#e63946');
}
function render() {
  renderChrome();
  const v = { today: vToday, train: vTrain, fuel: vFuel, stats: vStats, more: vMore }[UI.tab];
  $('#main').innerHTML = v();
  if (UI.tab === 'stats') loadPhotoStrip();
  if (UI.tab === 'today') loadTodayThumb();
  updateClocks();
}

/* ============================== view: TODAY ============================== */
const RING_C = 2 * Math.PI * 50;
function ring(pct, color, tick) {
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="none" stroke="#262626" stroke-width="10"/><circle ${tick ? `data-ring="${tick}"` : ''} cx="60" cy="60" r="50" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C * (1 - clamp(pct, 0, 1))}"/></svg>`;
}
function vToday() {
  const p = P(), date = UI.date, t = today();
  const d = dayRec(p.id, date) || {};
  const n = dayNum(p, date);
  const T = tasksFor(p, date), core = T.filter(x => !x.extra);
  const doneN = core.filter(x => x.done).length;
  const st = dayStatus(p, date);
  const miss = date === t ? firstMiss(p) : null;
  const sk = streak(p);
  const act = S.active[p.id] && S.sessions[S.active[p.id]];
  let h = `<div class="datebar"><button data-a="date" data-n="-1" aria-label="Previous day">‹</button><div class="d">${date === t ? 'Today' : date === addD(t, -1) ? 'Yesterday' : ''} <span class="mut">${fmtDate(date, { weekday: 'long', month: 'short', day: 'numeric' })}</span></div><button data-a="date" data-n="1" ${date >= t ? 'disabled style="opacity:.3"' : ''} aria-label="Next day">›</button></div>`;
  if (n < 1) h += `<div class="banner warn">This date is before ${esc(p.name)}'s challenge start (${fmtDate(p.start)}). Logging still works but won't count toward the 75.</div>`;
  if (miss && p.strict) {
    h += `<div class="banner bad"><b>Day ${dayNum(p, miss)} (${fmtDate(miss)}) isn't complete.</b><div class="sm mut" style="margin:4px 0 8px">75 Hard rules say a missed task means starting over at Day 1. If you did everything and just didn't log it, fix that day.</div>
      <div class="row wrap"><button class="btn sm" data-a="gotoDate" data-d="${miss}">Fix that day</button><button class="btn sm pri" data-a="restart">Restart at Day 1</button><button class="btn sm ghost" data-a="ackMiss" data-d="${miss}">Ignore</button></div></div>`;
  }
  if (act) h += `<div class="banner good row"><div class="grow"><b>${esc(act.title)}</b> in progress · <span data-clock="sess">${fmtT(activeMs(act) / 1000)}</span></div><button class="btn sm grn" data-a="tab" data-t="train">Resume</button></div>`;
  const pct = doneN / core.length;
  h += `<div class="card hero"><div class="ring">${ring(pct, st === 'done' ? '#52b788' : p.color)}<div class="in"><div class="n">${n >= 1 && n <= 75 ? n : n > 75 ? '✓' : '–'}</div><div class="of">${n >= 1 && n <= 75 ? 'OF 75' : n > 75 ? 'FINISHED' : 'NOT STARTED'}</div></div></div>
    <div class="grow"><div class="lbl">${esc(p.name)} · Attempt ${(p.attempts || []).length + 1}</div>
    <div style="font-family:var(--f-d);font-size:30px;line-height:1.05;margin:4px 0">${st === 'done' ? 'Day complete 💪' : `${doneN} of ${core.length} done`}</div>
    <div class="sm mut">${sk ? `🔥 ${sk}-day streak` : 'Start your streak today'}${n >= 1 && n <= 75 ? ` · ${75 - n} to go` : ''}</div>
    <div class="bar g" style="margin-top:8px"><i style="width:${pct * 100}%"></i></div></div></div>`;
  h += `<h3 class="h">The Six <small>NON-NEGOTIABLE</small></h3>`;
  h += core.map(x => taskRow(x, d, p, date)).join('');
  const ex = T.filter(x => x.extra);
  if (ex.length) h += `<h3 class="h">Extras <small>DON'T AFFECT THE STREAK</small></h3>` + ex.map(x => taskRow(x, d, p, date)).join('');
  // daily log
  h += `<h3 class="h">Daily log</h3><div class="card">
    <div class="grid2"><div class="field"><label class="lbl" for="f-wt">Weight (lb)</label><input id="f-wt" inputmode="decimal" placeholder="—" value="${esc(d.weight || '')}" data-in="day" data-f="weight"></div>
    <div class="field"><label class="lbl" for="f-sl">Sleep (hrs)</label><input id="f-sl" inputmode="decimal" placeholder="—" value="${esc(d.sleep || '')}" data-in="day" data-f="sleep"></div></div>
    <div class="field"><span class="lbl">Mood</span><div class="scale" style="margin-top:5px">${['😫', '😕', '😐', '🙂', '😄'].map((e, i) => `<button class="${d.mood === i + 1 ? 'on' : ''}" data-a="scale" data-f="mood" data-v="${i + 1}" aria-label="Mood ${i + 1}">${e}</button>`).join('')}</div></div>
    <div class="field"><span class="lbl">Energy</span><div class="scale" style="margin-top:5px">${[1, 2, 3, 4, 5].map(i => `<button class="${d.energy === i ? 'on' : ''}" data-a="scale" data-f="energy" data-v="${i}" aria-label="Energy ${i}" style="font-size:14px;font-weight:800">${'⚡'.repeat(Math.ceil(i / 2))}${i}</button>`).join('')}</div></div>
    <div class="field" style="margin:0"><label class="lbl" for="f-nt">Notes</label><textarea id="f-nt" placeholder="How did today go? Wins, struggles, what you ate…" data-in="day" data-f="notes">${esc(d.notes || '')}</textarea></div></div>`;
  const ss = sessionsOn(p.id, date);
  if (ss.length) h += `<h3 class="h">Logged today</h3><div class="card tight">${ss.map(sessRow).join('')}</div>`;
  return h;
}
function taskRow(x, d, p, date) {
  let act = '', extra = '';
  if (x.k === 'w1' || x.k === 'w2') act = x.done ? '' : `<button class="btn" data-a="tab" data-t="train">Go</button>`;
  if (x.k === 'diet') act = `<button class="btn ${d.diet === true ? 'grn' : ''}" data-a="diet" data-v="1" aria-label="Followed diet">✓</button><button class="btn ${d.diet === false ? 'pri' : ''}" data-a="diet" data-v="0" aria-label="Slipped">✗</button>`;
  if (x.k === 'photo') act = `<button class="btn" data-a="photo">${d.photo ? '<img id="todayThumb" alt="" style="width:28px;height:36px;object-fit:cover;border-radius:5px">' : '📷'}</button>`;
  if (x.k === 'am' || x.k === 'pm') act = x.done ? '' : `<button class="btn" data-a="stretchStart" data-r="${x.k === 'am' ? 'morning' : 'evening'}">Go</button>`;
  if (x.k === 'read') act = `<div class="stepper"><button data-a="pages" data-n="-1" aria-label="One page less">−</button><button data-a="pages" data-n="1" aria-label="One page more">+</button></div>`;
  if (x.k === 'water') {
    const w = d.water || 0, cups = Math.ceil(p.water / 16);
    extra = `<div class="water" aria-hidden="true">${Array.from({ length: cups }, (_, i) => `<i><b style="height:${clamp((w - i * 16) / 16, 0, 1) * 100}%"></b></i>`).join('')}</div>
      <div class="row" style="gap:6px"><button class="btn sm" data-a="water" data-n="-8">−8</button><button class="btn sm" data-a="water" data-n="8">+8</button><button class="btn sm" data-a="water" data-n="16">+16</button><button class="btn sm" data-a="water" data-n="32">+32 oz</button></div>`;
  }
  if (x.k === 'read') extra = `<div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-a="pages" data-n="5">+5</button><button class="btn sm" data-a="pages" data-n="10">+10</button><input style="padding:6px 10px;font-size:13px" placeholder="What are you reading?" value="${esc(d.book || '')}" data-in="day" data-f="book" aria-label="Book title"></div>`;
  const info = x.info ? `<div class="s" style="color:var(--grn)">${esc(x.info)}</div>` : '';
  return `<div class="task ${x.done ? 'done' : ''}"><button class="ck" data-a="ck" data-k="${x.k}" aria-pressed="${x.done}" aria-label="${esc(x.t)}">✓</button>
    <div class="grow"><div class="t">${x.ic} ${esc(x.t)}</div><div class="s">${esc(x.s)}</div>${info}${x.manual ? '<div class="auto">checked by hand</div>' : ''}${extra}</div><div class="act">${act}</div></div>`;
}
function sessRow(s) {
  const ic = s.kind === 'stretch' ? '🧘' : s.kind === 'free' ? (D.activities.find(a => a.name === s.activity)?.label.split(' ')[0] || '⏱️') : s.kind === 'legacy' ? '📁' : '🏋️';
  const live = !s.end;
  return `<button class="hist" style="width:100%;text-align:left" data-a="sessView" data-id="${s.id}"><div style="font-size:22px">${ic}</div><div class="grow"><div style="font-weight:700">${esc(s.title)}</div>
    <div class="xs mut">${fmtDate(s.date)} · ${live ? 'in progress' : mins(s) + ' min'}${s.outdoor ? ' · outdoor' : ''}${s.items ? ` · ${s.items.reduce((a, i) => a + i.sets.filter(x => x.done).length, 0)} sets` : ''}</div></div>
    ${s.kind !== 'stretch' && s.end ? (mins(s) >= P().minutes ? '<span class="tag g">counts</span>' : '<span class="tag">short</span>') : ''}</button>`;
}
async function loadTodayThumb() {
  const el = $('#todayThumb'); if (!el) return;
  try { const all = await PhotoDB.all(P().id); const r = all.find(x => x.date === UI.date); if (r) el.src = blobUrl(r); } catch (e) {}
}

/* ============================== view: TRAIN ============================== */
function vTrain() {
  const p = P();
  if (UI.stretch) return vStretchPlayer();
  const act = S.active[p.id] && S.sessions[S.active[p.id]];
  if (act) return act.kind === 'free' ? vFreePlayer(act) : vPlanPlayer(act);
  const prog = D.programs[p.program];
  const wk = UI.trainDay || WK[new Date().getDay()];
  const T = tasksFor(p, today());
  let h = `<h3 class="h">Today's training <small>${esc(prog ? prog.name.toUpperCase() : '')}</small></h3>`;
  h += `<div class="row" style="gap:8px;margin-bottom:10px"><div class="task grow ${T[0].done ? 'done' : ''}" style="margin:0;padding:8px 10px"><div class="ck" style="width:22px;height:22px">✓</div><div class="sm"><b>Workout 1</b></div></div><div class="task grow ${T[1].done ? 'done' : ''}" style="margin:0;padding:8px 10px"><div class="ck" style="width:22px;height:22px">✓</div><div class="sm"><b>Workout 2 · out</b></div></div></div>`;
  if (prog) {
    h += `<div class="chips" role="tablist">${Object.keys(WKN).map(k => `<button class="chip ${k === wk ? 'on' : ''}" data-a="trainDay" data-d="${k}">${WKN[k].slice(0, 3)}${k === WK[new Date().getDay()] ? ' •' : ''}</button>`).join('')}</div>`;
    h += (prog.week[wk] || []).map((s, i) => {
      const out = /outdoor/i.test(s.name);
      const est = s.exercises.reduce((a, e) => a + (parseDur(e.reps) / 60 || e.sets * 2.5), 0);
      return `<div class="card"><div class="sess"><div class="ic">${out ? '🌲' : '🏠'}</div><div class="grow"><div class="lbl">${esc(s.name)}</div><div class="tt">${esc(s.label)}</div>
        <div class="xs mut" style="margin:3px 0 8px">${s.exercises.length} exercises${s.rounds > 1 ? ` · ${s.rounds} rounds` : ''} · ~${Math.round(est)} min of work</div>
        <div class="xs dim" style="margin-bottom:10px">${s.exercises.map(e => esc(e.name)).join(' · ')}</div>
        <button class="btn pri" data-a="startPlan" data-d="${wk}" data-i="${i}">▶ Start</button></div></div></div>`;
    }).join('');
    if (prog.note) h += `<div class="banner warn sm">${esc(prog.note)}</div>`;
  }
  h += `<h3 class="h">Anything else counts</h3><div class="card"><div class="sm mut" style="margin-bottom:10px">Any 45 continuous minutes qualifies — hike, shovel, basketball with the kids. Time it live or log it after.</div>
    <div class="acts">${D.activities.map(a => `<button data-a="freeStart" data-n="${esc(a.name)}">${esc(a.label)}</button>`).join('')}<button data-a="freeCustom">✏️ Other</button></div>
    <button class="btn block" style="margin-top:10px" data-a="manualLog">＋ Log a workout I already did</button></div>`;
  h += `<h3 class="h">Stretch & recover</h3>` + Object.entries(D.stretches).map(([k, r]) => {
    const tot = r.stretches.reduce((a, s) => a + s.dur, 0);
    return `<button class="card rc" data-a="stretchStart" data-r="${k}" style="margin-bottom:8px"><div style="font-size:24px">${k === 'morning' ? '🌅' : k === 'evening' ? '🌙' : '🧘'}</div><div class="grow"><div style="font-weight:800">${esc(r.title)}</div><div class="xs mut">${r.stretches.length} stretches · ${Math.round(tot / 60)} min · guided with timer${S.settings.voice ? ' + voice' : ''}</div></div><span class="mut">›</span></button>`;
  }).join('');
  const recent = sessList().filter(s => s.pid === p.id && s.end).sort((a, b) => b.start - a.start).slice(0, 5);
  if (recent.length) h += `<h3 class="h">Recent</h3><div class="card tight">${recent.map(sessRow).join('')}</div>`;
  return h;
}
function playerTop(s, extra = '') {
  const p = P(), paused = !!s.pausedAt;
  return `<div class="player-top"><div class="row"><div class="grow"><div class="lbl">${esc(s.sub || (s.kind === 'free' ? 'Freestyle' : ''))}</div><div style="font-weight:800;font-size:17px">${esc(s.title)}</div></div>
    <label class="row sm" style="gap:6px"><span class="mut">Outdoor</span><span class="sw2"><input type="checkbox" data-in="outdoor" ${s.outdoor ? 'checked' : ''} aria-label="Outdoor session"><span></span></span></label></div>
    <div class="row" style="margin-top:6px"><div class="clock ${s.kind === 'free' ? '' : 'sm'}" data-clock="sess" style="${paused ? 'color:var(--gold)' : ''}">${fmtT(activeMs(s) / 1000)}</div><div class="grow"></div>
    <button class="btn" data-a="pause">${paused ? '▶ Resume' : '❚❚ Pause'}</button><button class="btn grn" data-a="finish">Finish</button></div>
    <div class="bar g" style="margin-top:8px"><i data-clock="sessbar" style="width:${clamp(activeMs(s) / (p.minutes * 60000), 0, 1) * 100}%"></i></div>
    <div class="xs mut" style="margin-top:4px" data-clock="sesslbl">${goalLabel(s)}</div>${extra}</div>`;
}
function goalLabel(s) { const p = P(), left = p.minutes * 60 - activeMs(s) / 1000; return left > 0 ? `${fmtT(left)} until this counts as a ${p.minutes}-minute workout${s.pausedAt ? ' · paused' : ''}` : `✓ ${p.minutes} minutes reached — this one counts`; }
function vPlanPlayer(s) {
  const doneSets = s.items.reduce((a, i) => a + i.sets.filter(x => x.done).length, 0), totSets = s.items.reduce((a, i) => a + i.sets.length, 0);
  let h = playerTop(s, `<div class="xs mut" style="margin-top:2px">${doneSets}/${totSets} sets${s.rounds > 1 ? ` · circuit: ${s.rounds} rounds` : ''}</div>`);
  h += s.items.map((it, ii) => {
    const last = lastFor(s.pid, it.name, s.id);
    const done = it.sets.every(x => x.done);
    const open = UI.openEx === undefined ? !done && s.items.findIndex(i => !i.sets.every(x => x.done)) === ii : UI.openEx === ii;
    const timed = parseDur(it.reps);
    const et = UI.exTimer && UI.exTimer.ii === ii ? UI.exTimer : null;
    return `<div class="ex ${done ? 'done' : ''}"><button class="ex-h" data-a="exOpen" data-i="${ii}"><div class="ck" style="width:26px;height:26px;border-radius:8px;border:2px solid ${done ? 'var(--grn)' : 'var(--dim)'};background:${done ? 'var(--grn)' : 'none'};display:flex;align-items:center;justify-content:center;color:#06140d;font-weight:900;flex:none">${done ? '✓' : ''}</div>
      <div class="grow"><div class="nm">${esc(it.name)}</div><div class="xs mut">${it.sets.length} × ${esc(it.reps)} · ${esc(it.equip || '')}</div>${last ? `<div class="last">Last (${fmtDate(last.date, { month: 'short', day: 'numeric' })}): ${last.sets.map(x => (x.reps || '✓') + (x.wt ? '@' + x.wt : '')).join(', ')}</div>` : ''}</div><span class="mut">${open ? '▾' : '▸'}</span></button>
      ${open ? `<div class="ex-b">${it.desc ? `<div class="desc">${esc(it.desc)}</div>` : ''}${it.mod ? `<div class="mod">⚠ ${esc(it.mod)}</div>` : ''}
        ${timed ? `<div class="row" style="margin:6px 0 10px">${et ? `<div class="clock sm" data-clock="ex">${fmtT((et.end - now()) / 1000)}</div><button class="btn sm" data-a="exTimerStop">Stop</button>` : `<button class="btn sm" data-a="exTimer" data-i="${ii}" data-s="${timed}">⏱ Start ${fmtT(timed)} timer</button>`}</div>` : ''}
        <div class="set" style="margin-bottom:2px"><span></span><span class="lbl" style="text-align:center">${timed ? 'Time' : 'Reps'}</span><span class="lbl" style="text-align:center">Weight</span><span></span></div>
        ${it.sets.map((x, si) => `<div class="set"><span class="no">${si + 1}</span><input inputmode="decimal" value="${esc(x.reps)}" placeholder="${esc(last && last.sets[si] ? last.sets[si].reps : it.reps)}" data-in="set" data-i="${ii}" data-s="${si}" data-f="reps" aria-label="Set ${si + 1} reps"><input inputmode="decimal" value="${esc(x.wt)}" placeholder="${esc(last && last.sets[si] && last.sets[si].wt ? last.sets[si].wt : (it.equip || '').match(/\d+\s*lb/) ? it.equip.match(/\d+/)[0] : 'BW')}" data-in="set" data-i="${ii}" data-s="${si}" data-f="wt" aria-label="Set ${si + 1} weight"><button class="ok ${x.done ? 'on' : ''}" data-a="setDone" data-i="${ii}" data-s="${si}" aria-label="Set ${si + 1} done">✓</button></div>`).join('')}
        <div class="row" style="gap:6px"><button class="btn sm ghost" data-a="addSet" data-i="${ii}">＋ Set</button>${it.sets.length > 1 ? `<button class="btn sm ghost" data-a="rmSet" data-i="${ii}">− Set</button>` : ''}</div></div>` : ''}</div>`;
  }).join('');
  h += `<div class="field"><label class="lbl" for="s-notes">Session notes</label><textarea id="s-notes" data-in="snotes" placeholder="How did it feel? Back OK?">${esc(s.notes || '')}</textarea></div>`;
  h += `<button class="btn block ghost" data-a="discard" style="color:var(--red)">Discard this session</button>`;
  return h + restBar();
}
function vFreePlayer(s) {
  let h = playerTop(s);
  h += `<div class="card"><div class="grid2"><div class="field"><label class="lbl" for="fd">Distance (optional)</label><input id="fd" inputmode="decimal" placeholder="e.g. 3.2 mi" value="${esc(s.distance || '')}" data-in="sfield" data-f="distance"></div>
    <div class="field"><label class="lbl" for="fe">Effort 1–10</label><input id="fe" inputmode="numeric" placeholder="—" value="${esc(s.effort || '')}" data-in="sfield" data-f="effort"></div></div>
    <div class="field" style="margin:0"><label class="lbl" for="s-notes">Notes</label><textarea id="s-notes" data-in="snotes" placeholder="Route, weather, how it felt">${esc(s.notes || '')}</textarea></div></div>
    <div class="sm mut" style="margin-bottom:10px">The timer keeps counting if you lock your phone or switch apps — it runs off the clock, not the screen.</div>
    <button class="btn block ghost" data-a="discard" style="color:var(--red)">Discard this session</button>`;
  return h;
}
function restBar() {
  if (!UI.rest) return '';
  return `<div class="rest" role="timer"><div><div class="lbl">Rest</div><div class="clock sm" data-clock="rest">${fmtT((UI.rest.end - now()) / 1000)}</div></div><div class="grow xs mut">${esc(UI.rest.next || '')}</div>
    <button class="btn sm" data-a="restAdd">+15s</button><button class="btn sm pri" data-a="restSkip">Skip</button></div>`;
}
function vStretchPlayer() {
  const st = UI.stretch, r = D.stretches[st.routine], cur = r.stretches[st.i];
  if (!cur) return '';
  return `<div class="player-top"><div class="row"><div class="grow"><div class="lbl">${esc(r.title)} · ${st.i + 1} of ${r.stretches.length}</div></div><button class="btn sm ghost" data-a="stretchQuit">✕ End</button></div>
    <div class="bar" style="margin-top:8px"><i style="width:${(st.i / r.stretches.length) * 100}%"></i></div></div>
    <div class="stretch-big"><div class="nm">${esc(cur.name)}</div><div class="lbl" style="margin-bottom:12px">${esc(cur.label)}</div>
    <div class="ring" style="margin:0 auto 14px;width:170px;height:170px">${ring(1 - st.left / cur.dur, P().color, 'st')}<div class="in"><div class="n" data-clock="st" style="font-size:52px">${fmtT(st.left)}</div><div class="of">${st.running ? 'HOLD' : 'PAUSED'}</div></div></div></div>
    <div class="card"><div class="desc" style="margin-bottom:8px">${esc(cur.desc)}</div>${cur.mod ? `<div class="mod" style="font-size:13px;color:var(--org);border-left:3px solid var(--org);padding:6px 8px">⚠ ${esc(cur.mod)}</div>` : ''}</div>
    <div class="grid3"><button class="btn" data-a="stPrev" ${st.i === 0 ? 'disabled' : ''}>‹ Prev</button><button class="btn pri" data-a="stToggle">${st.running ? '❚❚ Pause' : '▶ Go'}</button><button class="btn" data-a="stNext">Next ›</button></div>
    ${r.stretches[st.i + 1] ? `<div class="sm mut" style="margin-top:12px;text-align:center">Up next: <b>${esc(r.stretches[st.i + 1].name)}</b></div>` : ''}`;
}

/* ============================== view: FUEL ============================== */
function vFuel() {
  const segs = [['plan', 'Plan'], ['recipes', 'Recipes'], ['grocery', 'Groceries']];
  let h = `<div class="seg">${segs.map(([k, l]) => `<button class="${UI.fuel === k ? 'on' : ''}" data-a="fuel" data-f="${k}">${l}</button>`).join('')}</div>`;
  return h + (UI.fuel === 'plan' ? vPlan() : UI.fuel === 'recipes' ? vRecipes() : vGrocery());
}
function vPlan() {
  const p = P(), n = D.nutrition[p.program] || D.nutrition.dan, t = p.targets, d = dayRec(p.id, today()) || {};
  let h = `<div class="card"><div class="lbl" style="margin-bottom:8px">${esc(p.name)}'s daily targets</div><div class="macros"><div><b>${t.kcal}</b><span class="lbl">kcal</span></div><div><b>${t.p}g</b><span class="lbl">protein</span></div><div><b>${t.c}g</b><span class="lbl">carbs</span></div><div><b>${t.f}g</b><span class="lbl">fat</span></div></div>
    <div class="sm mut" style="margin-top:10px">${esc(n.focus)}</div></div>`;
  h += `<div class="task ${d.diet === true ? 'done' : ''}"><div class="grow"><div class="t">🥗 Did you stick to the diet today?</div><div class="s">No cheat meals, no alcohol</div></div><div class="act"><button class="btn ${d.diet === true ? 'grn' : ''}" data-a="diet" data-v="1" data-today="1">✓ Yes</button><button class="btn ${d.diet === false ? 'pri' : ''}" data-a="diet" data-v="0" data-today="1">✗</button></div></div>`;
  h += `<h3 class="h">Meal plan</h3><div class="card">${n.meals.map(([m, k, tt, x]) => `<div class="meal"><div><div style="font-weight:800">${m}</div><div class="lbl">~${k} kcal</div></div><div><div style="font-weight:700;margin-bottom:2px">${esc(tt)}</div><div class="sm mut">${esc(x)}</div></div></div>`).join('')}</div>`;
  h += `<div class="card">${n.notes.map(x => `<div class="sm" style="margin-bottom:8px">${esc(x)}</div>`).join('')}<div class="sm" style="color:var(--red)"><b>Eliminate:</b> ${esc(D.eliminate)}</div></div>`;
  return h;
}
function vRecipes() {
  const cats = ['all', 'breakfast', 'dinner', 'snack', 'prep'];
  const q = UI.rsearch.toLowerCase();
  const list = D.recipes.filter(r => (UI.rfilter === 'all' || r.category.includes(UI.rfilter)) && (!q || (r.title + ' ' + r.desc + ' ' + r.ingredients.map(i => i.name).join(' ')).toLowerCase().includes(q)));
  let h = `<input type="search" placeholder="Search recipes or ingredients…" value="${esc(UI.rsearch)}" data-in="rsearch" aria-label="Search recipes" style="margin-bottom:8px">
    <div class="chips">${cats.map(c => `<button class="chip ${UI.rfilter === c ? 'on' : ''}" data-a="rfilter" data-c="${c}">${c === 'prep' ? 'Batch prep' : c[0].toUpperCase() + c.slice(1)}</button>`).join('')}</div>`;
  h += list.length ? `<div class="card" style="padding:0">${list.map(r => `<button class="rc" data-a="recipe" data-id="${r.id}" style="border-bottom:1px solid var(--line)"><span class="sw" style="background:${esc(r.tagColor)}"></span><div class="grow"><div style="font-weight:800">${esc(r.title)}</div><div class="xs mut">${esc(r.desc)}</div><div class="lbl" style="margin-top:3px">${esc(r.tag)}</div></div><span class="mut">›</span></button>`).join('')}</div>` : `<div class="empty">No recipes match.</div>`;
  return h;
}
function fmtAmt(a) {
  if (!a) return '';
  const w = Math.floor(a), f = a - w, fr = [[0.125, '⅛'], [0.25, '¼'], [0.333, '⅓'], [0.5, '½'], [0.667, '⅔'], [0.75, '¾']];
  let best = ''; let bd = 0.06;
  fr.forEach(([v, s]) => { if (Math.abs(f - v) < bd) { bd = Math.abs(f - v); best = s; } });
  if (f < 0.06) return String(w);
  if (f > 0.94) return String(w + 1);
  return best ? (w ? w + best : best) : (Math.round(a * 10) / 10).toString();
}
function recipeSheet(id) {
  const r = D.recipes.find(x => x.id === id); if (!r) return;
  const sv = UI.rserv[id] || r.baseServings, k = sv / r.baseServings;
  sheet(`<div class="lbl">${esc(r.tag)}</div><h2>${esc(r.title)}</h2><div class="sm mut" style="margin-bottom:12px">${esc(r.desc)}</div>
    <div class="row" style="margin-bottom:6px"><div class="grow lbl">Servings</div><div class="stepper"><button data-a="serv" data-id="${id}" data-n="-1">−</button><div class="v">${sv}</div><button data-a="serv" data-id="${id}" data-n="1">+</button></div></div>
    <h3 class="h">Ingredients</h3>${r.ingredients.map(i => `<div class="ing"><span class="amt">${fmtAmt(i.amt * k)} ${esc(i.unit)}</span><span>${esc(i.name)}</span></div>`).join('')}
    <button class="btn block" style="margin-top:10px" data-a="toGrocery" data-id="${id}">🛒 Add ingredients to grocery list</button>
    <h3 class="h">Steps</h3>${r.steps.map((s, i) => { const tk = id + ':' + i, tm = UI.rtimers[tk]; return `<div class="step"><div class="n">${i + 1}</div><div class="grow"><div style="font-weight:700">${esc(s.title)}</div><div class="sm mut">${esc(s.text)}</div>
      ${s.timer ? `<div style="margin-top:6px">${tm ? `<span class="clock sm" style="font-size:26px" data-clock="rt:${tk}">${fmtT((tm - now()) / 1000)}</span> <button class="btn sm" data-a="rtimer" data-k="${tk}" data-s="0">Stop</button>` : `<button class="btn sm" data-a="rtimer" data-k="${tk}" data-s="${s.timer}">⏱ ${fmtT(s.timer)}</button>`}</div>` : ''}</div></div>`; }).join('')}
    ${r.notes ? `<div class="banner warn sm" style="margin-top:12px">${esc(r.notes)}</div>` : ''}<button class="btn block" data-a="closeSheet" style="margin-top:6px">Close</button>`);
  UI.openRecipe = id;
}
function vGrocery() {
  const G = S.grocery, f = UI.gfilter;
  const all = D.groceries.flatMap(sec => sec.items.map(it => ({ ...it, id: sec.name + '|' + it.name })));
  const custom = G.custom || [];
  const tot = all.length + custom.length, got = all.filter(i => G.checked[i.id]).length + custom.filter(i => i.got).length;
  const show = got_ => f === 'all' || (f === 'left' ? !got_ : got_);
  let h = `<div class="card"><div class="row"><div class="grow"><div style="font-family:var(--f-d);font-size:26px">${got} / ${tot}</div><div class="lbl">in the cart · shared by everyone</div></div><button class="btn sm" data-a="gClear">Reset list</button></div><div class="bar g" style="margin-top:8px"><i style="width:${tot ? got / tot * 100 : 0}%"></i></div></div>
    <div class="chips">${[['all', 'All'], ['left', 'Still need'], ['got', 'Got it']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-a="gfilter" data-f="${k}">${l}</button>`).join('')}</div>
    <form class="row" data-form="gAdd" style="margin-bottom:12px"><input name="n" placeholder="Add an item…" aria-label="Add grocery item"><button class="btn pri" type="submit">Add</button></form>`;
  const cu = custom.filter(i => show(i.got));
  if (cu.length) h += `<h3 class="h">🧾 My items</h3><div class="card tight">${cu.map(i => `<div class="row"><button class="gi ${i.got ? 'got' : ''}" data-a="gToggleC" data-id="${i.id}"><span class="box">✓</span><div class="grow"><div class="gn" style="font-weight:700">${esc(i.name)}</div>${i.qty ? `<div class="xs mut">${esc(i.qty)}</div>` : ''}</div></button><button class="btn sm ghost" data-a="gDel" data-id="${i.id}" aria-label="Remove ${esc(i.name)}">✕</button></div>`).join('')}</div>`;
  D.groceries.forEach(sec => {
    const items = sec.items.filter(it => show(!!G.checked[sec.name + '|' + it.name]));
    if (!items.length) return;
    h += `<h3 class="h">${sec.emoji} ${esc(sec.name)}</h3><div class="card tight">${items.map(it => { const id = sec.name + '|' + it.name, g = !!G.checked[id]; return `<button class="gi ${g ? 'got' : ''}" data-a="gToggle" data-id="${esc(id)}"><span class="box">✓</span><div class="grow"><div class="row" style="gap:6px"><span class="gn" style="font-weight:700">${esc(it.name)}</span><span class="xs" style="color:var(--gold)">${esc(it.qty)}</span></div><div class="xs mut">${esc(it.detail)}</div>${(it.tags || []).length ? `<div class="row" style="gap:4px;margin-top:4px">${it.tags.map(t => `<span class="tag ${t === 'p' ? 'r' : t === 'c' ? 'y' : t === 'f' ? 'b' : 'g'}">${esc(D.groceryTags[t] || t)}</span>`).join('')}</div>` : ''}</div></button>`; }).join('')}</div>`;
  });
  return h;
}

/* ============================== view: PROGRESS ============================== */
function vStats() {
  const p = P(), t = today();
  const n = clamp(dayNum(p, t), 0, 75);
  const days = []; for (let i = 0; i < 75; i++) days.push(addD(p.start, i));
  const doneDays = days.filter(d => d <= t && dayStatus(p, d) === 'done').length;
  const inRange = s => s.pid === p.id && s.date >= p.start && s.date <= t;
  const ss = sessList().filter(s => inRange(s) && s.end);
  const wk = ss.filter(isWorkout), totMin = wk.reduce((a, s) => a + mins(s), 0);
  const dr = Object.values(S.days).filter(d => d.pid === p.id && d.date >= p.start && d.date <= t);
  const water = dr.reduce((a, d) => a + (d.water || 0), 0), pages = dr.reduce((a, d) => a + (d.pages || 0), 0);
  const weights = Object.values(S.days).filter(d => d.pid === p.id && parseFloat(d.weight)).sort((a, b) => a.date < b.date ? -1 : 1).map(d => ({ date: d.date, w: parseFloat(d.weight) }));
  const wChange = weights.length > 1 ? weights[weights.length - 1].w - weights[0].w : null;
  let h = `<div class="card hero" style="margin-bottom:10px"><div class="ring" style="width:96px;height:96px">${ring(doneDays / 75, p.color)}<div class="in"><div class="n" style="font-size:34px">${doneDays}</div><div class="of">DAYS DONE</div></div></div>
    <div class="grow"><div class="lbl">${esc(p.name)} · attempt ${(p.attempts || []).length + 1}</div><div style="font-family:var(--f-d);font-size:28px">Day ${n || '–'} of 75</div><div class="sm mut">Started ${fmtDate(p.start, { month: 'short', day: 'numeric', year: 'numeric' })} · finish ${fmtDate(addD(p.start, 74), { month: 'short', day: 'numeric' })}</div></div></div>`;
  h += `<div class="stats"><div class="stat"><b>🔥${streak(p)}</b><span>Streak</span></div><div class="stat"><b>${n ? Math.round(doneDays / Math.max(1, Math.min(n, 75)) * 100) : 0}%</b><span>Days perfect</span></div><div class="stat"><b>${wk.length}</b><span>Workouts</span></div>
    <div class="stat"><b>${totMin >= 600 ? fmtNum(totMin / 60) + 'h' : totMin + 'm'}</b><span>Training</span></div><div class="stat"><b>${fmtNum(water / 128)}</b><span>Gallons</span></div><div class="stat"><b>${pages}</b><span>Pages read</span></div></div>`;
  h += `<h3 class="h">75-day board</h3><div class="card"><div class="cal">${days.map((d, i) => { const st = dayStatus(p, d); return `<button class="c-${st === 'done' ? 'done' : st === 'miss' ? 'miss' : st === 'part' ? 'part' : st === 'future' ? 'fut' : ''} ${d === t ? 'c-today' : ''}" data-a="dayView" data-d="${d}" aria-label="Day ${i + 1}, ${fmtDate(d)}: ${st}">${i + 1}</button>`; }).join('')}</div>
    <div class="legend"><span><i style="background:var(--grn)"></i>Complete</span><span><i style="background:rgba(244,196,48,.4)"></i>In progress</span><span><i style="background:rgba(230,57,70,.5)"></i>Missed</span><span><i style="outline:2px solid var(--gold)"></i>Today</span></div></div>`;
  // weight chart
  h += `<h3 class="h">Weight ${wChange != null ? `<small>${wChange > 0 ? '+' : ''}${fmtNum(wChange)} LB SINCE ${fmtDate(weights[0].date, { month: 'short', day: 'numeric' }).toUpperCase()}</small>` : ''}</h3><div class="card">${weights.length > 1 ? lineChart(weights) : `<div class="empty">Log your weight in Today → Daily log. Two entries make a trend line.</div>`}</div>`;
  // weekly minutes
  h += `<h3 class="h">Training minutes by week</h3><div class="card">${weekBars(p)}</div>`;
  // task completion breakdown
  const keys = tasksFor(p, t).filter(x => !x.extra);
  const past = days.filter(d => d <= t);
  h += `<h3 class="h">Where the misses come from</h3><div class="card">${keys.map(k => { const c = past.filter(d => tasksFor(p, d).find(x => x.k === k.k)?.done).length; const pc = past.length ? c / past.length : 0; return `<div style="margin-bottom:10px"><div class="row sm"><span class="grow">${k.ic} ${esc(k.t)}</span><span class="mut">${c}/${past.length}</span></div><div class="bar ${pc === 1 ? 'g' : ''}" style="margin-top:4px"><i style="width:${pc * 100}%"></i></div></div>`; }).join('')}</div>`;
  h += `<h3 class="h">Progress photos <small>STAY ON THIS DEVICE</small></h3><div class="card" id="photoStrip"><div class="empty">Loading…</div></div>`;
  const hist = sessList().filter(s => s.pid === p.id && s.end).sort((a, b) => b.start - a.start).slice(0, UI.histN || 15);
  h += `<h3 class="h">Session history</h3><div class="card tight">${hist.length ? hist.map(sessRow).join('') : '<div class="empty">No sessions yet. Your workouts show up here automatically.</div>'}</div>`;
  if (hist.length >= (UI.histN || 15)) h += `<button class="btn block" data-a="histMore">Show more</button>`;
  if ((p.attempts || []).length) h += `<h3 class="h">Past attempts</h3><div class="card tight">${p.attempts.map((a, i) => `<div class="hist"><div class="grow"><b>Attempt ${i + 1}</b><div class="xs mut">${fmtDate(a.start)} → ${fmtDate(a.end)} · reached day ${a.reached}${a.note ? ' · ' + esc(a.note) : ''}</div></div></div>`).join('')}</div>`;
  return h;
}
function lineChart(pts) {
  const W = 600, H = 200, pl = 36, pr = 10, pt = 12, pb = 24;
  const xs = pts.map(p => pd(p.date).getTime()), ys = pts.map(p => p.w);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.floor(Math.min(...ys) - 2), y1 = Math.ceil(Math.max(...ys) + 2);
  const X = v => pl + (x1 === x0 ? 0.5 : (v - x0) / (x1 - x0)) * (W - pl - pr), Y = v => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(p.w).toFixed(1)}`).join('');
  const ticks = [y0, Math.round((y0 + y1) / 2), y1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight trend from ${ys[0]} to ${ys[ys.length - 1]} pounds">
    ${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#262626"/><text x="${pl - 6}" y="${Y(v) + 4}" fill="#9a948a" font-size="11" text-anchor="end" font-family="DM Mono,monospace">${v}</text>`).join('')}
    <path d="${path}" fill="none" stroke="${esc(P().color)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${X(xs[i])}" cy="${Y(p.w)}" r="4" fill="${esc(P().color)}"><title>${fmtDate(p.date)}: ${p.w} lb</title></circle>`).join('')}
    <text x="${pl}" y="${H - 6}" fill="#9a948a" font-size="11" font-family="DM Mono,monospace">${fmtDate(pts[0].date, { month: 'short', day: 'numeric' })}</text>
    <text x="${W - pr}" y="${H - 6}" fill="#9a948a" font-size="11" text-anchor="end" font-family="DM Mono,monospace">${fmtDate(pts[pts.length - 1].date, { month: 'short', day: 'numeric' })}</text></svg>`;
}
function weekBars(p) {
  const t = today(); const weeks = [];
  for (let w = 0; w < 11; w++) { const a = addD(p.start, w * 7); if (a > t) break; const b = addD(a, 6); const m = sessList().filter(s => s.pid === p.id && s.end && isWorkout(s) && s.date >= a && s.date <= b).reduce((x, s) => x + mins(s), 0); weeks.push({ w: w + 1, m }); }
  if (!weeks.length) return '<div class="empty">Starts once your challenge does.</div>';
  const goal = p.minutes * 2 * 7, max = Math.max(goal, ...weeks.map(x => x.m));
  const W = 600, H = 180, bw = (W - 20) / 11;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Training minutes per week"><line x1="0" x2="${W}" y1="${150 - goal / max * 130}" y2="${150 - goal / max * 130}" stroke="#52b788" stroke-dasharray="4 4"/>
    <text x="${W}" y="${150 - goal / max * 130 - 4}" fill="#52b788" font-size="10" text-anchor="end" font-family="DM Mono,monospace">GOAL ${goal}</text>
    ${weeks.map((x, i) => { const hh = x.m / max * 130; return `<rect x="${10 + i * bw + 4}" y="${150 - hh}" width="${bw - 8}" height="${hh}" rx="4" fill="${x.m >= goal ? '#52b788' : '#f4c430'}"><title>Week ${x.w}: ${x.m} min</title></rect><text x="${10 + i * bw + bw / 2}" y="168" fill="#9a948a" font-size="10" text-anchor="middle" font-family="DM Mono,monospace">W${x.w}</text>${x.m ? `<text x="${10 + i * bw + bw / 2}" y="${146 - hh}" fill="#f2ece0" font-size="10" text-anchor="middle" font-family="DM Mono,monospace">${x.m}</text>` : ''}`; }).join('')}</svg>`;
}
async function loadPhotoStrip() {
  const el = $('#photoStrip'); if (!el) return;
  let all = []; try { all = await PhotoDB.all(P().id); } catch (e) {}
  if (!$('#photoStrip')) return;
  if (!all.length) { el.innerHTML = '<div class="empty">Take your daily photo from Today. Photos are kept privately on this phone and never uploaded.</div>'; return; }
  const first = all[0], last = all[all.length - 1];
  el.innerHTML = (all.length > 1 ? `<div class="grid2" style="margin-bottom:10px">${[first, last].map(r => `<div><img src="${blobUrl(r)}" alt="Photo ${fmtDate(r.date)}" style="width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px"><div class="lbl" style="text-align:center;margin-top:4px">Day ${dayNum(P(), r.date)} · ${fmtDate(r.date, { month: 'short', day: 'numeric' })}</div></div>`).join('')}</div>` : '') +
    `<div class="photos">${all.slice().reverse().map(r => `<button data-a="photoView" data-id="${esc(r.id)}"><img src="${blobUrl(r)}" alt="" loading="lazy"><span>D${dayNum(P(), r.date)}</span></button>`).join('')}</div>`;
}
function daySheet(date) {
  const p = P(), d = dayRec(p.id, date) || {}, T = tasksFor(p, date), st = dayStatus(p, date);
  sheet(`<div class="lbl">Day ${dayNum(p, date)} · ${st === 'done' ? '✅ complete' : st === 'miss' ? '❌ missed' : st === 'future' ? 'upcoming' : 'in progress'}</div><h2>${fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
    ${T.map(x => `<div class="row sm" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${x.done ? '✅' : '⬜'}</span><span class="grow">${esc(x.t)}${x.info ? ` <span class="mut">· ${esc(x.info)}</span>` : ''}</span></div>`).join('')}
    <div class="grid3" style="margin:12px 0"><div class="stat"><b>${d.water || 0}</b><span>oz water</span></div><div class="stat"><b>${d.pages || 0}</b><span>pages</span></div><div class="stat"><b>${esc(d.weight || '–')}</b><span>weight</span></div></div>
    ${d.notes ? `<div class="card sm">${esc(d.notes)}</div>` : ''}
    ${sessionsOn(p.id, date).map(sessRow).join('')}
    ${st !== 'future' ? `<button class="btn pri block" style="margin-top:12px" data-a="gotoDate" data-d="${date}">Open this day to edit</button>` : ''}<button class="btn block" style="margin-top:8px" data-a="closeSheet">Close</button>`);
}
function sessSheet(id) {
  const s = S.sessions[id]; if (!s) return;
  sheet(`<div class="lbl">${fmtDate(s.date)} · ${s.kind === 'stretch' ? 'stretch' : s.kind === 'free' ? 'freestyle' : s.kind === 'legacy' ? 'imported' : 'program'}</div><h2>${esc(s.title)}</h2>
    <div class="grid3" style="margin:8px 0 12px"><div class="stat"><b>${mins(s)}</b><span>minutes</span></div><div class="stat"><b>${s.outdoor ? 'Yes' : 'No'}</b><span>outdoor</span></div><div class="stat"><b>${s.start ? new Date(s.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '–'}</b><span>started</span></div></div>
    ${s.distance ? `<div class="sm">Distance: <b>${esc(s.distance)}</b></div>` : ''}${s.effort ? `<div class="sm">Effort: <b>${esc(s.effort)}/10</b></div>` : ''}
    ${s.items ? s.items.map(i => `<div class="row sm" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="grow"><b>${esc(i.name)}</b></span><span class="mut">${i.sets.filter(x => x.done).map(x => (x.reps || '✓') + (x.wt ? '@' + x.wt : '')).join(', ') || 'skipped'}</span></div>`).join('') : ''}
    ${s.notes ? `<div class="card sm" style="margin-top:10px">${esc(s.notes)}</div>` : ''}
    ${s.end ? `<div class="field" style="margin-top:12px"><label class="lbl" for="em">Fix the minutes</label><div class="row"><input id="em" inputmode="numeric" value="${mins(s)}"><label class="row sm" style="gap:6px;white-space:nowrap"><span class="sw2"><input type="checkbox" id="eo" ${s.outdoor ? 'checked' : ''}><span></span></span>Outdoor</label></div></div>
    <button class="btn block" data-a="sessSave" data-id="${id}">Save changes</button>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn grow" data-a="closeSheet">Close</button><button class="btn ghost" style="color:var(--red)" data-a="sessDel" data-id="${id}">Delete</button></div>`);
}

/* ============================== view: MORE ============================== */
function vMore() {
  const st = S.settings;
  let h = `<h3 class="h">People</h3><div class="card tight">${S.order.map(id => { const p = S.profiles[id]; return `<button class="hist" style="width:100%;text-align:left" data-a="profEdit" data-id="${esc(id)}"><span style="width:14px;height:14px;border-radius:50%;background:${esc(p.color)};flex:none"></span><div class="grow"><b>${esc(p.name)}</b><div class="xs mut">Day ${clamp(dayNum(p, today()), 0, 75) || '–'} · started ${fmtDate(p.start)} · ${D.programs[p.program] ? esc(D.programs[p.program].name) : 'custom'} · ${p.strict ? 'strict rules' : 'flexible'}</div></div><span class="mut">›</span></button>`; }).join('')}
    <button class="btn block ghost" data-a="profAdd" style="margin-top:6px">＋ Add a person</button></div>`;
  h += `<h3 class="h">Coaching</h3><div class="card tight">
    ${tgl('sound', 'Beeps', 'Rest and timer alerts')}${tgl('voice', 'Voice coach', 'Speaks exercise names and countdowns')}${tgl('haptics', 'Vibration', 'Buzz when timers end')}
    <div class="toggle"><div><b>Rest between sets</b><div class="xs mut">Starts after you check off a set</div></div><select data-in="rest" style="width:auto">${[0, 30, 45, 60, 90, 120].map(v => `<option value="${v}" ${st.rest === v ? 'selected' : ''}>${v ? v + ' sec' : 'Off'}</option>`).join('')}</select></div></div>`;
  h += `<h3 class="h">Google Sheets sync</h3><div class="card">
    <div class="sm mut" style="margin-bottom:10px">Keeps every phone in the house in step and puts a readable <b>Daily Log</b> and <b>Workouts</b> tab in your own Google Sheet. Setup steps are in <code>backend/README.md</code> in your GitHub repo. Photos are never uploaded.</div>
    <div class="field"><label class="lbl" for="su">Web app URL</label><input id="su" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(st.syncUrl)}" data-in="syncUrl"></div>
    <div class="field"><label class="lbl" for="stk">Sync passcode</label><input id="stk" type="password" placeholder="The TOKEN you set in Apps Script" value="${esc(st.syncToken)}" data-in="syncToken"></div>
    <div class="row"><button class="btn pri grow" data-a="syncNow" ${st.syncUrl ? '' : 'disabled'}>Sync now</button></div>
    <div class="xs mut" style="margin-top:8px" id="syncMsg">${st.lastSync ? 'Last synced ' + new Date(st.lastSync).toLocaleString() : 'Not connected — everything is saved on this device.'}</div></div>`;
  h += `<h3 class="h">Your data</h3><div class="card tight">
    <button class="hist" style="width:100%;text-align:left" data-a="exportJson"><span style="font-size:20px">💾</span><div class="grow"><b>Back up everything</b><div class="xs mut">Download a .json file you can restore later</div></div></button>
    <button class="hist" style="width:100%;text-align:left" data-a="exportCsv"><span style="font-size:20px">📊</span><div class="grow"><b>Export to spreadsheet</b><div class="xs mut">Daily log + workouts as .csv files</div></div></button>
    <button class="hist" style="width:100%;text-align:left" data-a="importJson"><span style="font-size:20px">📥</span><div class="grow"><b>Restore from a backup</b><div class="xs mut">Merges with what's here — nothing newer is overwritten</div></div></button>
    <button class="hist" style="width:100%;text-align:left" data-a="legacy"><span style="font-size:20px">📁</span><div class="grow"><b>Bring in data from the old app</b><div class="xs mut">${legacyFound() ? 'Found old 75 Hard data on this device' : 'Checklist, water and weights from the April version'}</div></div></button>
  </div>`;
  h += `<div class="card sm mut"><b style="color:var(--tx)">Install it like an app:</b> on iPhone tap Share → <i>Add to Home Screen</i>. On Android tap ⋮ → <i>Install app</i>. It then opens full screen and works offline.</div>
    <div class="xs dim" style="text-align:center;margin:16px 0">75 HARD v${VERSION} · <a href="../index.html">Original app</a></div>
    <button class="btn block ghost" data-a="wipe" style="color:var(--red)">Erase all data on this device</button>`;
  return h;
}
const tgl = (k, t, s) => `<label class="toggle"><div><b>${t}</b><div class="xs mut">${s}</div></div><span class="sw2"><input type="checkbox" data-in="setting" data-k="${k}" ${S.settings[k] ? 'checked' : ''}><span></span></span></label>`;
function profSheet(id) {
  const p = id ? S.profiles[id] : null, isNew = !p;
  const v = p || { name: '', color: '#4cc9f0', program: 'carrie', start: today(), targets: { kcal: 1800, p: 140, c: 160, f: 60 }, water: 128, pages: 10, minutes: 45, stretchAM: true, stretchPM: true, strict: true };
  sheet(`<h2>${isNew ? 'Add a person' : 'Edit ' + esc(v.name)}</h2>
    <form data-form="prof" data-id="${esc(id || '')}">
    <div class="grid2"><div class="field"><label class="lbl" for="pn">Name</label><input id="pn" name="name" required value="${esc(v.name)}" ${isNew ? 'autofocus' : ''}></div><div class="field"><label class="lbl" for="pc">Color</label><input id="pc" type="color" name="color" value="${esc(v.color)}" style="height:44px;padding:4px"></div></div>
    <div class="grid2"><div class="field"><label class="lbl" for="ps">Day 1 was</label><input id="ps" type="date" name="start" value="${esc(v.start)}" max="${addD(today(), 30)}"></div>
    <div class="field"><label class="lbl" for="pp">Workout plan</label><select id="pp" name="program">${Object.entries(D.programs).map(([k, x]) => `<option value="${k}" ${v.program === k ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
    <div class="lbl" style="margin-bottom:5px">Daily nutrition targets</div>
    <div class="grid2" style="grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px">${[['kcal', 'kcal'], ['p', 'protein g'], ['c', 'carbs g'], ['f', 'fat g']].map(([k, l]) => `<label class="xs mut">${l}<input inputmode="numeric" name="t_${k}" value="${esc(v.targets[k])}"></label>`).join('')}</div>
    <div class="grid3" style="margin-bottom:12px"><label class="xs mut">Water oz<input inputmode="numeric" name="water" value="${v.water}"></label><label class="xs mut">Pages<input inputmode="numeric" name="pages" value="${v.pages}"></label><label class="xs mut">Workout min<input inputmode="numeric" name="minutes" value="${v.minutes}"></label></div>
    <label class="toggle"><div><b>Morning stretch</b><div class="xs mut">Extra daily task</div></div><span class="sw2"><input type="checkbox" name="stretchAM" ${v.stretchAM ? 'checked' : ''}><span></span></span></label>
    <label class="toggle"><div><b>Evening stretch</b><div class="xs mut">Extra daily task</div></div><span class="sw2"><input type="checkbox" name="stretchPM" ${v.stretchPM ? 'checked' : ''}><span></span></span></label>
    <label class="toggle"><div><b>Strict 75 Hard rules</b><div class="xs mut">Flags a missed day and offers a restart at Day 1</div></div><span class="sw2"><input type="checkbox" name="strict" ${v.strict ? 'checked' : ''}><span></span></span></label>
    <button class="btn pri block" type="submit" style="margin-top:12px">${isNew ? 'Add' : 'Save'}</button></form>
    ${!isNew ? `<div class="row" style="margin-top:8px"><button class="btn grow" data-a="restart" data-id="${esc(id)}">Restart at Day 1</button>${S.order.length > 1 ? `<button class="btn ghost" style="color:var(--red)" data-a="profDel" data-id="${esc(id)}">Remove</button>` : ''}</div>` : ''}`);
}

/* ============================== sessions ============================== */
function startSession(rec) {
  const p = P();
  if (S.active[p.id] && S.sessions[S.active[p.id]]) { toast('Finish or discard the current session first'); UI.tab = 'train'; render(); return; }
  const s = Object.assign({ id: uid(), pid: p.id, date: today(), start: now(), pausedMs: 0, pausedAt: null, end: null, outdoor: false, notes: '', u: now() }, rec);
  S.sessions[s.id] = s; S.active[p.id] = s.id; UI.openEx = undefined; save(); unlockAudio(); keepAwake(true);
  UI.tab = 'train'; closeSheet(); render(); window.scrollTo(0, 0);
  say(`Starting ${s.title}. Let's go.`);
}
function finishSession(force) {
  const p = P(), s = S.sessions[S.active[p.id]]; if (!s) return;
  const m = mins(s);
  if (!force && s.kind !== 'stretch' && m < p.minutes) {
    sheet(`<h2>Only ${m} minutes so far</h2><div class="sm mut" style="margin-bottom:14px">75 Hard workouts need ${p.minutes} continuous minutes. If you finish now it's saved in your history but won't check off a workout.</div>
      <button class="btn pri block" data-a="closeSheet">Keep going</button><button class="btn block" style="margin-top:8px" data-a="finishForce">Finish anyway</button>`);
    return;
  }
  if (s.pausedAt) { s.pausedMs += now() - s.pausedAt; s.pausedAt = null; }
  s.end = now(); touch(s); delete S.active[p.id]; UI.rest = null; UI.exTimer = null; keepAwake(false);
  save(); closeSheet();
  const T = tasksFor(p, s.date);
  const msg = m >= p.minutes ? `Logged ${m} minutes. ${T[0].done && T[1].done ? 'Both workouts done today!' : T[0].done ? 'Workout 1 done.' : ''}` : `Saved ${m} minutes.`;
  toast(msg); say(msg); beep(2, 988); buzz([80, 60, 80]);
  UI.tab = 'today'; UI.date = today(); render(); window.scrollTo(0, 0);
}
function curSess() { const p = P(); return S.active[p.id] && S.sessions[S.active[p.id]]; }

/* stretch player */
let stInt = null;
function stretchStart(routine) {
  const r = D.stretches[routine]; if (!r) return;
  unlockAudio(); keepAwake(true);
  UI.stretch = { routine, i: 0, left: r.stretches[0].dur, running: true, started: now(), last: now() };
  UI.tab = 'train'; closeSheet(); render(); window.scrollTo(0, 0);
  say(`${r.title}. First: ${r.stretches[0].name}. ${r.stretches[0].label}.`);
  runStretch();
}
function runStretch() {
  clearInterval(stInt);
  stInt = setInterval(() => {
    const st = UI.stretch; if (!st) { clearInterval(stInt); return; }
    const t = now(), dt = (t - st.last) / 1000; st.last = t;
    if (!st.running) return;
    st.left -= dt;
    if (st.left <= 3.2 && st.left > 2.2 && !st.warned) { st.warned = true; beep(1, 660); }
    if (st.left <= 0) stretchGo(1, true);
    else updateClocks();
  }, 250);
}
function stretchGo(dir, auto) {
  const st = UI.stretch, r = D.stretches[st.routine];
  st.i += dir; st.warned = false;
  if (st.i >= r.stretches.length) return stretchDone();
  st.i = Math.max(0, st.i);
  const c = r.stretches[st.i]; st.left = c.dur; st.last = now();
  if (auto) { beep(2); buzz(); }
  say(`${auto ? 'Switch. ' : ''}${c.name}. ${c.label}.`);
  if (UI.tab === 'train') render();
}
function stretchDone() {
  const st = UI.stretch, r = D.stretches[st.routine], p = P();
  const s = { id: uid(), pid: p.id, date: today(), kind: 'stretch', routine: st.routine, title: r.title, start: st.started, end: now(), pausedMs: 0, outdoor: false, u: now() };
  S.sessions[s.id] = s; UI.stretch = null; clearInterval(stInt); keepAwake(false); save();
  beep(3, 988); buzz([80, 60, 80]); say('Routine complete. Nice work.'); toast(`${r.title} complete ✓`);
  UI.tab = 'today'; UI.date = today(); render();
}

/* ============================== clocks ============================== */
function updateClocks() {
  const s = curSess();
  if (s) {
    const ms = activeMs(s);
    $$('[data-clock="sess"]').forEach(e => { e.textContent = fmtT(ms / 1000); });
    $$('[data-clock="sessbar"]').forEach(e => { e.style.width = clamp(ms / (P().minutes * 60000), 0, 1) * 100 + '%'; });
    $$('[data-clock="sesslbl"]').forEach(e => { e.textContent = goalLabel(s); });
    // milestone announcement
    const m = Math.floor(ms / 60000);
    if (!s.pausedAt && m !== UI.lastMin) {
      if (UI.lastMin !== undefined && m === P().minutes) { beep(3, 988); buzz([100, 80, 100]); say(`${m} minutes. This workout now counts.`); }
      UI.lastMin = m;
    }
  }
  if (UI.rest) {
    const left = (UI.rest.end - now()) / 1000;
    if (left <= 0) { UI.rest = null; beep(2); buzz(); say('Rest over. Next set.'); $('.rest') && $('.rest').remove(); }
    else $$('[data-clock="rest"]').forEach(e => { e.textContent = fmtT(left); });
  }
  if (UI.exTimer) {
    const left = (UI.exTimer.end - now()) / 1000;
    if (left <= 0) {
      const et = UI.exTimer; UI.exTimer = null; beep(3, 988); buzz([100, 80, 100]); say('Time. Nice work.');
      const ss = curSess(); if (ss && ss.items[et.ii]) { const x = ss.items[et.ii].sets.find(z => !z.done); if (x) { x.done = true; x.reps = x.reps || ss.items[et.ii].reps; touch(ss); save(); } }
      if (UI.tab === 'train' && !sheetOpen()) render();
    } else $$('[data-clock="ex"]').forEach(e => { e.textContent = fmtT(left); });
  }
  if (UI.stretch) {
    $$('[data-clock="st"]').forEach(e => { e.textContent = fmtT(Math.max(0, UI.stretch.left)); });
    const cur = D.stretches[UI.stretch.routine].stretches[UI.stretch.i];
    $$('[data-ring="st"]').forEach(e => { e.setAttribute('stroke-dashoffset', RING_C * clamp(UI.stretch.left / cur.dur, 0, 1)); });
  }
  Object.entries(UI.rtimers).forEach(([k, end]) => {
    const left = (end - now()) / 1000;
    if (left <= 0) { delete UI.rtimers[k]; beep(3); buzz([100, 80, 100]); toast('⏱ Recipe timer done'); say('Timer done.'); if (UI.openRecipe && sheetOpen()) recipeSheet(UI.openRecipe); }
    else $$(`[data-clock="rt:${k}"]`).forEach(e => { e.textContent = fmtT(left); });
  });
}
setInterval(updateClocks, 500);

/* ============================== actions ============================== */
const A = {
  tab: el => { UI.tab = el.dataset.t; if (UI.tab === 'today') UI.date = UI.date || today(); closeSheet(); render(); window.scrollTo(0, 0); },
  who: el => { S.settings.active = el.dataset.id; UI.openEx = undefined; save({ noSync: true }); render(); },
  date: el => { const n = addD(UI.date, +el.dataset.n); if (n <= today()) { UI.date = n; render(); } },
  gotoDate: el => { UI.date = el.dataset.d; UI.tab = 'today'; closeSheet(); render(); window.scrollTo(0, 0); },
  ackMiss: el => { const p = P(); p.ack = p.ack || {}; p.ack[el.dataset.d] = true; touch(p); save(); render(); },
  restart: el => {
    const id = el.dataset.id || P().id, p = S.profiles[id];
    sheet(`<h2>Restart ${esc(p.name)} at Day 1?</h2><div class="sm mut" style="margin-bottom:14px">Today becomes Day 1. Everything you've logged stays in your history and this attempt is saved under Past attempts.</div>
      <button class="btn pri block" data-a="restartGo" data-id="${esc(id)}">Yes, start over today</button><button class="btn block" style="margin-top:8px" data-a="closeSheet">Cancel</button>`);
  },
  restartGo: el => {
    const p = S.profiles[el.dataset.id], t = today();
    p.attempts = p.attempts || [];
    p.attempts.push({ start: p.start, end: addD(t, -1), reached: clamp(dayNum(p, addD(t, -1)), 0, 75) });
    p.start = t; p.ack = {}; touch(p); save(); closeSheet(); UI.date = t; UI.tab = 'today'; render(); toast('Day 1. Let\'s go. 💪'); say('Day one. Let\'s go.');
  },
  ck: el => {
    const p = P(), d = touch(dayRec(p.id, UI.date, true)), k = el.dataset.k;
    const T = tasksFor(p, UI.date).find(x => x.k === k);
    const want = !T.done;
    d.manual = d.manual || {};
    if (want === T.auto) delete d.manual[k]; else d.manual[k] = want;
    if (k === 'diet') d.diet = want ? true : (d.diet === true ? null : d.diet);
    if (k === 'photo' && want && !d.photo) { delete d.manual[k]; save(); pickPhoto(UI.date); return; }
    if (want) buzz(30);
    save(); render();
  },
  diet: el => {
    const p = P(), date = el.dataset.today ? today() : UI.date, d = touch(dayRec(p.id, date, true)), v = el.dataset.v === '1';
    d.diet = d.diet === v ? null : v; if (d.manual) delete d.manual.diet;
    if (d.diet === false && p.strict) toast('Logged. Under strict rules this day won\'t count.');
    save(); render();
  },
  water: el => { const d = touch(dayRec(P().id, UI.date, true)); const before = d.water || 0; d.water = Math.max(0, before + +el.dataset.n); if (before < P().water && d.water >= P().water) { toast('Gallon done 💧'); buzz([60, 40, 60]); } save(); render(); },
  pages: el => { const d = touch(dayRec(P().id, UI.date, true)); d.pages = Math.max(0, (d.pages || 0) + +el.dataset.n); save(); render(); },
  scale: el => { const d = touch(dayRec(P().id, UI.date, true)); const v = +el.dataset.v; d[el.dataset.f] = d[el.dataset.f] === v ? 0 : v; save(); render(); },
  photo: () => pickPhoto(UI.date),
  photoView: async el => {
    const all = await PhotoDB.all(P().id), r = all.find(x => x.id === el.dataset.id); if (!r) return;
    sheet(`<div class="lbl">Day ${dayNum(P(), r.date)}</div><h2>${fmtDate(r.date, { weekday: 'long', month: 'long', day: 'numeric' })}</h2><img src="${blobUrl(r)}" alt="" style="width:100%;border-radius:12px;margin:8px 0"><div class="row"><button class="btn grow" data-a="closeSheet">Close</button><button class="btn ghost" style="color:var(--red)" data-a="photoDel" data-id="${esc(r.id)}">Delete</button></div>`);
  },
  photoDel: async el => { const id = el.dataset.id; await PhotoDB.del(id); const [pid, date] = id.split('|'); const d = dayRec(pid, date); if (d) { d.photo = false; touch(d); save(); } closeSheet(); render(); },
  trainDay: el => { UI.trainDay = el.dataset.d; render(); },
  startPlan: el => {
    const p = P(), sp = D.programs[p.program].week[el.dataset.d][+el.dataset.i];
    startSession({ kind: 'plan', title: sp.label, sub: `${WKN[el.dataset.d]} · ${sp.name}`, outdoor: /outdoor/i.test(sp.name), rounds: sp.rounds,
      items: sp.exercises.map(e => ({ name: e.name, reps: e.reps, equip: e.equip, desc: e.desc, mod: e.mod, sets: Array.from({ length: e.sets || 1 }, () => ({ reps: '', wt: '', done: false })) })) });
  },
  freeStart: el => startSession({ kind: 'free', title: el.dataset.n, activity: el.dataset.n, outdoor: OUTDOOR_ACTS.includes(el.dataset.n) }),
  freeCustom: () => sheet(`<h2>What are you doing?</h2><form data-form="freeCustom"><input name="n" placeholder="e.g. Shoveling snow" required autofocus><label class="toggle"><b>Outdoors</b><span class="sw2"><input type="checkbox" name="o"><span></span></span></label><button class="btn pri block" type="submit">Start timer</button></form>`),
  manualLog: () => sheet(`<h2>Log a past workout</h2><form data-form="manual">
    <div class="field"><label class="lbl" for="ma">Activity</label><select id="ma" name="a">${D.activities.map(a => `<option>${esc(a.name)}</option>`).join('')}<option>Strength workout</option><option>Other</option></select></div>
    <div class="grid2"><div class="field"><label class="lbl" for="mm">Minutes</label><input id="mm" name="m" inputmode="numeric" value="${P().minutes}" required></div><div class="field"><label class="lbl" for="md">Date</label><input id="md" type="date" name="d" value="${UI.date}" max="${today()}"></div></div>
    <div class="field"><label class="lbl" for="mt">Started at</label><input id="mt" type="time" name="t" value="${pad(new Date().getHours())}:00"></div>
    <label class="toggle"><b>Outdoors</b><span class="sw2"><input type="checkbox" name="o" checked><span></span></span></label>
    <div class="field" style="margin-top:10px"><input name="n" placeholder="Notes (optional)"></div>
    <button class="btn pri block" type="submit">Save workout</button></form>`),
  exOpen: el => { const i = +el.dataset.i, s = curSess(); const curOpen = UI.openEx === undefined ? s.items.findIndex(x => !x.sets.every(z => z.done)) : UI.openEx; UI.openEx = curOpen === i ? -1 : i; render(); },
  setDone: el => {
    const s = curSess(), it = s.items[+el.dataset.i], x = it.sets[+el.dataset.s];
    x.done = !x.done; touch(s);
    if (x.done) {
      if (!x.reps) { const inp = $(`input[data-in="set"][data-i="${el.dataset.i}"][data-s="${el.dataset.s}"][data-f="reps"]`); x.reps = (inp && inp.placeholder && !/\D/.test(inp.placeholder)) ? inp.placeholder : (parseInt(it.reps) || ''); x.reps = String(x.reps); }
      if (!x.wt) { const inp = $(`input[data-in="set"][data-i="${el.dataset.i}"][data-s="${el.dataset.s}"][data-f="wt"]`); x.wt = inp && inp.placeholder && inp.placeholder !== 'BW' ? inp.placeholder : ''; }
      buzz(30);
      const allDone = it.sets.every(z => z.done);
      const nextIt = s.items.find(z => !z.sets.every(q => q.done));
      if (allDone) { UI.openEx = undefined; if (nextIt) say(`Next: ${nextIt.name}`); }
      if (S.settings.rest && (!allDone || nextIt)) { UI.rest = { end: now() + S.settings.rest * 1000, next: allDone ? (nextIt ? 'Next: ' + nextIt.name : '') : `Set ${it.sets.findIndex(z => !z.done) + 1} of ${it.name}` }; unlockAudio(); }
      if (!nextIt) { say('All sets done. Finish when you hit your time.'); toast('All exercises checked ✓'); }
    }
    save(); render();
  },
  addSet: el => { const s = curSess(); s.items[+el.dataset.i].sets.push({ reps: '', wt: '', done: false }); touch(s); save(); render(); },
  rmSet: el => { const s = curSess(); s.items[+el.dataset.i].sets.pop(); touch(s); save(); render(); },
  exTimer: el => { unlockAudio(); UI.exTimer = { ii: +el.dataset.i, end: now() + (+el.dataset.s) * 1000 }; say(`${fmtT(+el.dataset.s).replace(':00', '')} minutes. Go.`); render(); },
  exTimerStop: () => { UI.exTimer = null; render(); },
  restAdd: () => { if (UI.rest) UI.rest.end += 15000; updateClocks(); },
  restSkip: () => { UI.rest = null; render(); },
  pause: () => { const s = curSess(); if (s.pausedAt) { s.pausedMs += now() - s.pausedAt; s.pausedAt = null; say('Resumed'); } else { s.pausedAt = now(); say('Paused'); } touch(s); save(); render(); },
  finish: () => finishSession(false),
  finishForce: () => finishSession(true),
  discard: () => sheet(`<h2>Discard this session?</h2><div class="sm mut" style="margin-bottom:14px">The timer and sets for this session will be deleted.</div><button class="btn pri block" data-a="discardGo">Discard</button><button class="btn block" style="margin-top:8px" data-a="closeSheet">Keep it</button>`),
  discardGo: () => { const p = P(), s = curSess(); if (s) { s.del = true; touch(s); } delete S.active[p.id]; UI.rest = null; UI.exTimer = null; keepAwake(false); save(); closeSheet(); render(); },
  stretchStart: el => stretchStart(el.dataset.r),
  stToggle: () => { const st = UI.stretch; st.running = !st.running; st.last = now(); unlockAudio(); render(); },
  stNext: () => stretchGo(1), stPrev: () => stretchGo(-1),
  stretchQuit: () => { UI.stretch = null; clearInterval(stInt); keepAwake(false); speechSynthesis && speechSynthesis.cancel(); render(); },
  sessView: el => sessSheet(el.dataset.id),
  sessSave: el => { const s = S.sessions[el.dataset.id], m = parseInt($('#em').value); if (m >= 0) { s.manualMin = m; } s.outdoor = $('#eo').checked; touch(s); save(); closeSheet(); render(); toast('Saved'); },
  sessDel: el => { const s = S.sessions[el.dataset.id]; s.del = true; touch(s); if (S.active[s.pid] === s.id) delete S.active[s.pid]; save(); closeSheet(); render(); toast('Deleted'); },
  dayView: el => daySheet(el.dataset.d),
  histMore: () => { UI.histN = (UI.histN || 15) + 30; render(); },
  fuel: el => { UI.fuel = el.dataset.f; render(); },
  rfilter: el => { UI.rfilter = el.dataset.c; render(); },
  recipe: el => recipeSheet(el.dataset.id),
  serv: el => { const r = D.recipes.find(x => x.id === el.dataset.id); UI.rserv[r.id] = clamp((UI.rserv[r.id] || r.baseServings) + +el.dataset.n, 1, 24); recipeSheet(r.id); },
  rtimer: el => { const k = el.dataset.k, s = +el.dataset.s; if (s) { UI.rtimers[k] = now() + s * 1000; unlockAudio(); } else delete UI.rtimers[k]; recipeSheet(k.split(':')[0]); },
  toGrocery: el => {
    const r = D.recipes.find(x => x.id === el.dataset.id), k = (UI.rserv[r.id] || r.baseServings) / r.baseServings, G = S.grocery; let n = 0;
    r.ingredients.forEach(i => { if (!G.custom.some(c => c.name.toLowerCase() === i.name.toLowerCase() && !c.got)) { G.custom.push({ id: uid(), name: i.name, qty: `${fmtAmt(i.amt * k)} ${i.unit}`.trim() + ` · ${r.title}`, got: false }); n++; } });
    touch(G); save(); toast(n ? `Added ${n} items to groceries` : 'Already on your list');
  },
  gfilter: el => { UI.gfilter = el.dataset.f; render(); },
  gToggle: el => { const G = S.grocery, id = el.dataset.id; if (G.checked[id]) delete G.checked[id]; else G.checked[id] = 1; touch(G); save(); render(); },
  gToggleC: el => { const it = S.grocery.custom.find(x => x.id === el.dataset.id); it.got = !it.got; touch(S.grocery); save(); render(); },
  gDel: el => { S.grocery.custom = S.grocery.custom.filter(x => x.id !== el.dataset.id); touch(S.grocery); save(); render(); },
  gClear: () => sheet(`<h2>Reset the grocery list?</h2><div class="sm mut" style="margin-bottom:14px">Unchecks everything and removes items you've already got from "My items".</div><button class="btn pri block" data-a="gClearGo">Reset</button><button class="btn block" style="margin-top:8px" data-a="closeSheet">Cancel</button>`),
  gClearGo: () => { const G = S.grocery; G.checked = {}; G.custom = G.custom.filter(x => !x.got); touch(G); save(); closeSheet(); render(); },
  profEdit: el => profSheet(el.dataset.id),
  profAdd: () => profSheet(null),
  profDel: el => sheet(`<h2>Remove ${esc(S.profiles[el.dataset.id].name)}?</h2><div class="sm mut" style="margin-bottom:14px">Their profile disappears from this device. Back up first if you might want it later.</div><button class="btn pri block" data-a="profDelGo" data-id="${esc(el.dataset.id)}">Remove</button><button class="btn block" style="margin-top:8px" data-a="closeSheet">Cancel</button>`),
  profDelGo: el => { const id = el.dataset.id; S.profiles[id].del = true; touch(S.profiles[id]); S.order = S.order.filter(x => x !== id); delete S.profiles[id]; S.settings.active = S.order[0]; save(); closeSheet(); render(); },
  syncNow: () => sync(true),
  exportJson: () => { const blob = new Blob([JSON.stringify({ app: '75hard', version: VERSION, exported: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' }); dl(blob, `75hard-backup-${today()}.json`); },
  exportCsv: () => { dl(new Blob([csvDays()], { type: 'text/csv' }), `75hard-daily-log-${today()}.csv`); setTimeout(() => dl(new Blob([csvSessions()], { type: 'text/csv' }), `75hard-workouts-${today()}.csv`), 400); },
  importJson: () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.onchange = async () => { try { const j = JSON.parse(await inp.files[0].text()); importAny(j); } catch (e) { toast('That file couldn\'t be read'); } }; inp.click(); },
  legacy: () => legacySheet(),
  legacyGo: () => { const n = importLegacy(legacyFromLocal(), true); closeSheet(); render(); toast(n ? `Brought in ${n} days from the old app` : 'No old data found on this device'); },
  wipe: () => sheet(`<h2>Erase everything?</h2><div class="sm mut" style="margin-bottom:14px">Deletes all logs, sessions and photos on this device. Data already synced to Google Sheets stays there. This can't be undone.</div><button class="btn pri block" data-a="wipeGo">Erase this device</button><button class="btn block" style="margin-top:8px" data-a="closeSheet">Cancel</button>`),
  wipeGo: async () => { localStorage.removeItem(KEY); try { indexedDB.deleteDatabase('h75_photos'); } catch (e) {} location.reload(); },
  closeSheet: (el, ev) => { if (el.dataset.self && ev.target !== el) return; closeSheet(); if (UI.openRecipe) UI.openRecipe = null; },
  onboardGo: () => { S.onboarded = true; save(); closeSheet(); render(); }
};

/* forms */
const F = {
  prof: (form, fd) => {
    const id0 = form.dataset.id, isNew = !id0;
    const id = id0 || (fd.get('name').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'p') + '-' + uid().slice(-4);
    const p = isNew ? mkProfile(id, '', '#4cc9f0', fd.get('program'), today()) : S.profiles[id];
    p.name = fd.get('name').trim() || p.name; p.color = fd.get('color'); p.start = fd.get('start') || p.start; p.program = fd.get('program');
    ['kcal', 'p', 'c', 'f'].forEach(k => { const v = parseInt(fd.get('t_' + k)); if (v > 0) p.targets[k] = v; });
    ['water', 'pages', 'minutes'].forEach(k => { const v = parseInt(fd.get(k)); if (v > 0) p[k] = v; });
    p.stretchAM = !!fd.get('stretchAM'); p.stretchPM = !!fd.get('stretchPM'); p.strict = !!fd.get('strict');
    touch(p);
    if (isNew) { S.profiles[id] = p; S.order.push(id); S.settings.active = id; }
    save(); closeSheet(); render(); toast(isNew ? `Added ${p.name}` : 'Saved');
  },
  freeCustom: (f, fd) => startSession({ kind: 'free', title: fd.get('n').trim(), activity: fd.get('n').trim(), outdoor: !!fd.get('o') }),
  manual: (f, fd) => {
    const p = P(), m = parseInt(fd.get('m')) || 0, date = fd.get('d') || today(), [hh, mm] = (fd.get('t') || '12:00').split(':').map(Number);
    const st = pd(date); st.setHours(hh, mm);
    const s = { id: uid(), pid: p.id, date, kind: 'free', title: fd.get('a'), activity: fd.get('a'), outdoor: !!fd.get('o'), start: st.getTime(), end: st.getTime() + m * 60000, manualMin: m, pausedMs: 0, notes: fd.get('n') || '', logged: true, u: now() };
    S.sessions[s.id] = s; save(); closeSheet(); render(); toast(`Logged ${m} min of ${s.title}`);
  },
  gAdd: (f, fd) => { const n = (fd.get('n') || '').trim(); if (!n) return; S.grocery.custom.unshift({ id: uid(), name: n, qty: '', got: false }); touch(S.grocery); save(); render(); setTimeout(() => { const i = $('[data-form="gAdd"] input'); i && i.focus(); }, 30); }
};

/* inputs */
let inT = null;
function onInput(el, ev) {
  const t = el.dataset.in;
  if (t === 'day') { const d = dayRec(P().id, UI.date, true); d[el.dataset.f] = el.value; touch(d); clearTimeout(inT); inT = setTimeout(() => save(), 500); return; }
  if (t === 'set') { const s = curSess(); s.items[+el.dataset.i].sets[+el.dataset.s][el.dataset.f] = el.value; touch(s); clearTimeout(inT); inT = setTimeout(() => save(), 500); return; }
  if (t === 'snotes') { const s = curSess(); s.notes = el.value; touch(s); clearTimeout(inT); inT = setTimeout(() => save(), 500); return; }
  if (t === 'sfield') { const s = curSess(); s[el.dataset.f] = el.value; touch(s); clearTimeout(inT); inT = setTimeout(() => save(), 500); return; }
  if (t === 'rsearch') { UI.rsearch = el.value; clearTimeout(inT); inT = setTimeout(() => { render(); const i = $('[data-in="rsearch"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); return; }
  if (ev.type !== 'change') return;
  if (t === 'outdoor') { const s = curSess(); s.outdoor = el.checked; touch(s); save(); render(); }
  if (t === 'setting') { S.settings[el.dataset.k] = el.checked; save({ noSync: true }); if (el.dataset.k === 'sound' && el.checked) { unlockAudio(); beep(); } if (el.dataset.k === 'voice' && el.checked) say('Voice coach on.'); }
  if (t === 'rest') { S.settings.rest = +el.value; save({ noSync: true }); }
  if (t === 'syncUrl') { S.settings.syncUrl = el.value.trim(); S.settings.cursor = 0; S.settings.lastPush = 0; save({ noSync: true }); render(); }
  if (t === 'syncToken') { S.settings.syncToken = el.value.trim(); save({ noSync: true }); }
}

document.addEventListener('click', ev => {
  unlockAudio();
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const f = A[el.dataset.a]; if (!f) return;
  if (el.tagName === 'BUTTON' || el.dataset.self) ev.preventDefault();
  f(el, ev);
});
document.addEventListener('input', ev => { const el = ev.target.closest('[data-in]'); if (el) onInput(el, ev); });
document.addEventListener('change', ev => { const el = ev.target.closest('[data-in]'); if (el) onInput(el, ev); });
document.addEventListener('submit', ev => { const f = ev.target.closest('[data-form]'); if (!f) return; ev.preventDefault(); F[f.dataset.form](f, new FormData(f)); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && sheetOpen()) closeSheet(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (UI.date > today() || (UI.tab === 'today' && UI.lastSeenDay !== today())) UI.date = today(); UI.lastSeenDay = today(); if (curSess() || UI.stretch) keepAwake(true); render(); if (S.settings.syncUrl) sync(); } });

/* ============================== export / import ============================== */
function dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function csvDays() {
  const rows = [['Person', 'Date', 'Challenge day', 'Status', 'Workout 1', 'Workout 2 (outdoor)', 'Diet', 'Water oz', 'Pages', 'Book', 'Photo', 'Weight', 'Sleep', 'Mood', 'Energy', 'Workout minutes', 'Notes']];
  const keys = new Set(Object.values(S.days).map(d => d.pid + '|' + d.date));
  sessList().forEach(s => keys.add(s.pid + '|' + s.date));
  [...keys].sort().forEach(k => {
    const [pid, date] = k.split('|'), p = S.profiles[pid]; if (!p) return;
    const d = dayRec(pid, date) || {}, T = tasksFor(p, date), g = x => T.find(t => t.k === x)?.done ? 'yes' : 'no';
    rows.push([p.name, date, attemptDay(p, date), dayStatus(p, date), g('w1'), g('w2'), d.diet === true ? 'yes' : d.diet === false ? 'no' : '', d.water || 0, d.pages || 0, d.book || '', d.photo ? 'yes' : 'no', d.weight || '', d.sleep || '', d.mood || '', d.energy || '', sessionsOn(pid, date).filter(isWorkout).filter(s => s.end).reduce((a, s) => a + mins(s), 0), d.notes || '']);
  });
  return rows.map(r => r.map(csvCell).join(',')).join('\n');
}
function csvSessions() {
  const rows = [['Person', 'Date', 'Type', 'Title', 'Minutes', 'Outdoor', 'Counts (>= goal)', 'Sets done', 'Detail', 'Distance', 'Effort', 'Notes']];
  sessList().filter(s => s.end).sort((a, b) => a.start - b.start).forEach(s => {
    const p = S.profiles[s.pid]; if (!p) return;
    rows.push([p.name, s.date, s.kind, s.title, mins(s), s.outdoor ? 'yes' : 'no', isWorkout(s) && mins(s) >= p.minutes ? 'yes' : 'no', s.items ? s.items.reduce((a, i) => a + i.sets.filter(x => x.done).length, 0) : '',
      s.items ? s.items.map(i => i.name + ': ' + i.sets.filter(x => x.done).map(x => (x.reps || '✓') + (x.wt ? '@' + x.wt : '')).join(' ')).join(' | ') : '', s.distance || '', s.effort || '', s.notes || '']);
  });
  return rows.map(r => r.map(csvCell).join(',')).join('\n');
}
/** merge records from another copy: newer `u` wins, never deletes local data */
function mergeRecord(type, rec) {
  if (!rec || !rec.id && type !== 'grocery') return false;
  if (type === 'profile') {
    const cur = S.profiles[rec.id];
    if (rec.del) { if (cur && (rec.u || 0) > (cur.u || 0)) { delete S.profiles[rec.id]; S.order = S.order.filter(x => x !== rec.id); if (S.settings.active === rec.id) S.settings.active = S.order[0]; return true; } return false; }
    if (!cur || (rec.u || 0) > (cur.u || 0)) { S.profiles[rec.id] = rec; if (!S.order.includes(rec.id)) S.order.push(rec.id); return true; }
  } else if (type === 'day') {
    const cur = S.days[rec.id]; if (!cur || (rec.u || 0) > (cur.u || 0)) { S.days[rec.id] = rec; return true; }
  } else if (type === 'session') {
    const cur = S.sessions[rec.id];
    if (!cur || (rec.u || 0) > (cur.u || 0)) { S.sessions[rec.id] = rec; if (!rec.end && !rec.del && !S.active[rec.pid]) S.active[rec.pid] = rec.id; if ((rec.end || rec.del) && S.active[rec.pid] === rec.id) delete S.active[rec.pid]; return true; }
  } else if (type === 'grocery') {
    if ((rec.u || 0) > (S.grocery.u || 0)) { S.grocery = Object.assign({ checked: {}, custom: [] }, rec, { id: 'grocery' }); return true; }
  }
  return false;
}
function importAny(j) {
  if (j && j.app === '75hard' && j.data && j.data.v === 3) {
    const d = j.data; let n = 0;
    Object.values(d.profiles || {}).forEach(r => n += mergeRecord('profile', r));
    Object.values(d.days || {}).forEach(r => n += mergeRecord('day', r));
    Object.values(d.sessions || {}).forEach(r => n += mergeRecord('session', r));
    if (d.grocery) n += mergeRecord('grocery', d.grocery);
    save(); render(); toast(`Restored ${n} records`); return;
  }
  if (j && typeof j === 'object' && Object.keys(j).some(k => k.startsWith('75h_'))) { const n = importLegacy(j, true); render(); toast(`Brought in ${n} days from the old app`); return; }
  toast('That doesn\'t look like a 75 Hard backup');
}

/* ---------- legacy (v1/v2 pages on the same site) ---------- */
const LEGACY_START = '2026-04-12';
const LEGACY_TASKS = ['w1', 'w2', 'diet', 'water', 'read', 'photo', 'am', 'pm'];
function legacyFromLocal() { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('75h_')) o[k] = localStorage.getItem(k); } } catch (e) {} return o; }
function legacyFound() { return Object.keys(legacyFromLocal()).some(k => /^75h_(dan|carrie)_(check|water|days|weight)/.test(k)); }
function legacySheet() {
  const L = legacyFromLocal(), n = Object.keys(L).filter(k => /^75h_(dan|carrie)_check_/.test(k)).length;
  sheet(`<h2>Old app data</h2><div class="sm mut" style="margin-bottom:12px">${n ? `Found <b>${n}</b> checklist days from the original 75 Hard pages on this device.` : 'Nothing from the old app was found in this browser. If you backed up the old app from its developer console, use <b>Restore from a backup</b> and pick that file.'}<br><br>Checklist ticks, water, weekly weights and workout minutes are copied in for Dan and Carrie as an earlier attempt starting ${fmtDate(LEGACY_START, { month: 'long', day: 'numeric', year: 'numeric' })}. The old data is left untouched.</div>
    ${n ? '<button class="btn pri block" data-a="legacyGo">Bring it in</button>' : ''}<button class="btn block" style="margin-top:8px" data-a="closeSheet">Close</button>`);
}
function importLegacy(L, addAttempt) {
  const parse = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (e) { return null; } };
  let n = 0; const seen = {};
  Object.entries(L).forEach(([k, raw]) => {
    let m = k.match(/^75h_(dan|carrie)_check_(\d{4}-\d{2}-\d{2})$/);
    if (m && S.profiles[m[1]]) {
      const v = parse(raw) || {}; const d = dayRec(m[1], m[2], true); d.manual = d.manual || {};
      LEGACY_TASKS.forEach((t, i) => { if (v[i] === true && d.manual[t] === undefined) d.manual[t] = true; });
      if (v[2] === true && d.diet == null) d.diet = true;
      d.legacy = true; touch(d); n++; seen[m[1]] = seen[m[1]] && seen[m[1]] > m[2] ? seen[m[1]] : m[2]; return;
    }
    m = k.match(/^75h_(dan|carrie)_water_(\d{4}-\d{2}-\d{2})$/);
    if (m && S.profiles[m[1]]) { const v = parse(raw); if (Array.isArray(v)) { const d = dayRec(m[1], m[2], true); d.water = Math.max(d.water || 0, v.filter(Boolean).length * 16); touch(d); } return; }
    m = k.match(/^75h_(dan|carrie)_weight$/);
    if (m && S.profiles[m[1]]) { const v = parse(raw) || {}; Object.entries(v).forEach(([wk, w]) => { const i = parseInt(String(wk).replace(/\D/g, '')); if (w && !isNaN(i)) { const d = dayRec(m[1], addD(LEGACY_START, i * 7), true); if (!d.weight) { d.weight = String(w); touch(d); } } }); return; }
    m = k.match(/^75h_workout_prog_(dan|carrie)_(\d{4}-\d{2}-\d{2})_(\d+)$/);
    if (m && S.profiles[m[1]]) { const v = parse(raw) || {}; const id = 'legacy-' + m[1] + '-' + m[2] + '-' + m[3]; if (!S.sessions[id] && v.mins) { const st = pd(m[2]); st.setHours(m[3] === '0' ? 7 : 17); S.sessions[id] = { id, pid: m[1], date: m[2], kind: 'legacy', title: m[3] === '0' ? 'Workout 1 (old app)' : 'Workout 2 (old app)', outdoor: m[3] === '1', start: st.getTime(), end: st.getTime() + v.mins * 60000, manualMin: Math.round(v.mins), pausedMs: 0, u: now() }; } }
  });
  if (addAttempt) Object.entries(seen).forEach(([pid, last]) => {
    const p = S.profiles[pid]; p.attempts = p.attempts || [];
    if (!p.attempts.some(a => a.start === LEGACY_START) && p.start > LEGACY_START) { p.attempts.unshift({ start: LEGACY_START, end: last, reached: diffD(LEGACY_START, last) + 1, note: 'from the original app' }); touch(p); }
  });
  save(); return n;
}

/* ============================== sync (Google Apps Script) ============================== */
let syncing = false;
function setDot(c, msg) { const d = $('#syncDot'); if (d) { d.className = 'sync-dot ' + (c || ''); d.title = msg || ''; } const m = $('#syncMsg'); if (m && msg) m.textContent = msg; }
async function sync(manual) {
  const st = S.settings;
  if (!st.syncUrl || syncing) return;
  if (!navigator.onLine) { setDot('err', 'Offline — changes are saved and will sync when you reconnect'); return; }
  syncing = true; setDot('busy', 'Syncing…');
  const pushFrom = st.lastPush || 0, startedAt = now();
  const recs = [];
  Object.values(S.profiles).forEach(r => { if ((r.u || 0) > pushFrom) recs.push({ t: 'profile', id: r.id, u: r.u, pid: r.id, date: '', data: r }); });
  Object.values(S.days).forEach(r => { if ((r.u || 0) > pushFrom) recs.push({ t: 'day', id: r.id, u: r.u, pid: r.pid, date: r.date, data: r }); });
  Object.values(S.sessions).forEach(r => { if ((r.u || 0) > pushFrom) recs.push({ t: 'session', id: r.id, u: r.u, pid: r.pid, date: r.date, data: r }); });
  if ((S.grocery.u || 0) > pushFrom) recs.push({ t: 'grocery', id: 'grocery', u: S.grocery.u, pid: '', date: '', data: S.grocery });
  try {
    const res = await fetch(st.syncUrl, { method: 'POST', body: JSON.stringify({ action: 'sync', token: st.syncToken, device: st.device, since: st.cursor || 0, records: recs }) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error === 'unauthorized' ? 'Wrong sync passcode' : (j.error || 'Sync failed'));
    let changed = 0;
    (j.records || []).forEach(r => { changed += mergeRecord(r.t, r.data) ? 1 : 0; });
    st.cursor = j.cursor || st.cursor; st.lastPush = startedAt; st.lastSync = now();
    save({ noSync: true });
    setDot('ok', `Synced ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · sent ${recs.length}, received ${changed}`);
    if (changed && !document.activeElement?.matches('input,textarea')) render();
    if (manual) toast(`Synced · sent ${recs.length}, got ${changed}`);
  } catch (e) {
    setDot('err', 'Sync problem: ' + (e.message || e) + ' — your data is safe on this device');
    if (manual) toast(e.message || 'Sync failed');
  } finally { syncing = false; }
}
window.addEventListener('online', () => sync());
setInterval(() => { if (!document.hidden && S.settings.syncUrl) sync(); }, 90000);

/* ============================== boot ============================== */
function onboard() {
  const found = legacyFound();
  sheet(`<div style="font-family:var(--f-d);font-size:40px;line-height:1">75 <span style="color:var(--red)">HARD</span></div>
    <div class="sm mut" style="margin:6px 0 14px">Everything from the old pages — workouts, stretches, diet, recipes and groceries — now lives in one app that tracks itself. Log a workout and it checks itself off. Drink water and the gallon fills. Miss a day and it tells you.</div>
    <div class="card tight sm"><b>When is Day 1?</b><div class="mut xs" style="margin-bottom:8px">Set each person's start date. You can change it any time in More.</div>
    ${S.order.map(id => `<div class="row" style="margin-bottom:6px"><span class="grow"><b>${esc(S.profiles[id].name)}</b></span><input type="date" style="width:auto" value="${S.profiles[id].start}" data-in="obStart" data-id="${esc(id)}"></div>`).join('')}</div>
    ${found ? `<div class="banner good sm">Found data from the old app on this phone. <button class="btn sm" data-a="legacyGo" style="margin-left:6px">Bring it in</button></div>` : ''}
    <button class="btn pri block" data-a="onboardGo">Let's go</button>`, { nograb: true });
}
document.addEventListener('change', ev => { const el = ev.target.closest('[data-in="obStart"]'); if (el && el.value) { const p = S.profiles[el.dataset.id]; p.start = el.value; touch(p); save(); } });

// recover a stretch? (not persisted) — resume an active session's wake lock
if (curSess()) keepAwake(true);
UI.lastSeenDay = today();
render();
if (!S.onboarded) onboard();
if (S.settings.syncUrl) sync();
window.__h75 = { S, UI, tasksFor, dayStatus, importLegacy, mergeRecord, csvDays, csvSessions, version: VERSION };
})();
