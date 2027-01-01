(() => {
'use strict';
const D = window.DATA, F = window.FamilySync, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = { get(k, d) { try { const v = localStorage.getItem('cq27.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('cq27.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
const uid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
const NAMES = ['爸爸', '妈妈', '大姐', '哥哥', '妹妹', '弟弟'];
const CATS = ['餐饮', '交通', '门票', '购物', '住宿', '其他'];
const CUR = { CNY: { s: '¥', n: '人民币' }, TWD: { s: 'NT$', n: '台币' }, MYR: { s: 'RM', n: '马币' } };
/* ---------- 资料 ---------- */
let dev = LS.get('dev'); if (!dev) { dev = uid(); LS.set('dev', dev); }
let M = LS.get('m', {}), me = LS.get('me', null), code = window.__CODE || 'EKJ-PS3-ZS3', rate = LS.get('rate', { TWD: 4.943, MYR: 0.623, at: 0 }), wx = LS.get('wx2', {});
/* 全家共用同一份资料，打开就连线。以前用别的家庭码试过的手机，先清掉那份测试资料 */
{ const old = LS.get('code', ''); if (old && old !== code) { M = {}; LS.set('m', M); } LS.set('code', code); }
let lastT = Object.values(M).reduce((a, v) => Math.max(a, v[1]), 0);
let ui = { tab: 'today', day: null, list: 'book', scope: 'all', open: {}, edit: 0, showDone: 0, sheet: null, drv: null, form: null }, saveFail = false;
let heard = LS.get('heard', []);
const newer = (a, b) => !b || a[1] > b[1] || (a[1] === b[1] && a[2] > b[2]);
const get = (p, d) => M[p] ? M[p][0] : d;
const persist = () => { if (!LS.set('m', M) && !saveFail) { saveFail = true; toast('手机存储空间不足，资料可能没有保存'); } };
function put(p, v) { lastT = Math.max(Date.now(), lastT + 1); M[p] = [v, lastT, dev]; persist(); sync.changed(); }
function merge(o) {
  let n = 0; if (!o || typeof o !== 'object') return 0;
  for (const [k, v] of Object.entries(o)) if (/^[a-z]:[\w:-]{1,60}$/.test(k) && Array.isArray(v) && typeof v[1] === 'number' && isFinite(v[1]) && typeof v[2] === 'string' && newer(v, M[k])) { M[k] = v; n++; if (v[1] > lastT && v[1] < Date.now() + 864e5) lastT = v[1]; }
  if (n) persist(); return n;
}
const sync = new F.Sync({ dev, getState: () => M, onRemote: o => { if (merge(o)) refresh(); }, onStatus: () => paintDot(), who: () => me });
const pname = i => get('p:' + i) || NAMES[i];
const base = Object.fromEntries(D.stops.map(s => [s.id, s]));
function stops(d) {
  const o = { ...base }; for (const k in M) if (k.startsWith('s:')) o[k.slice(2)] = { ...(base[k.slice(2)] || {}), ...M[k][0], id: k.slice(2) };
  return Object.values(o).filter(s => !s.del && (d == null || s.d === d)).sort((a, b) => a.d - b.d || (a.t || '99').localeCompare(b.t || '99') || a.id.localeCompare(b.id));
}
const items = pre => Object.keys(M).filter(k => k.startsWith(pre) && M[k][0] && !M[k][0].del).map(k => ({ id: k.slice(pre.length), ...M[k][0], _t: M[k][1] }));
const expenses = () => items('x:').filter(x => x.cur in CUR && x.amt > 0).sort((a, b) => (b.d || 0) - (a.d || 0) || (b.at || 0) - (a.at || 0));

/* ---------- 时间（一律用重庆时间） ---------- */
function now() { const t = new Date(Date.now() + 288e5); const day = Math.floor((Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - Date.UTC(2027, 0, 1)) / 864e5) + 1; return { day, hm: String(t.getUTCHours()).padStart(2, '0') + ':' + String(t.getUTCMinutes()).padStart(2, '0') }; }
const shown = () => ui.day ?? Math.min(6, Math.max(1, now().day));
const mins = t => { const [h, m] = (t || '0:0').split(':'); return h * 60 + +m; };
function focus(d) {
  const n = now(), L = stops(d); if (!L.length) return {};
  if (d !== n.day) return { s: L[0], tag: n.day < 1 && d === 1 ? `还有${1 - n.day}天出发` : '当天第一站' };
  const cur = L.find(s => s.t <= n.hm && n.hm < (s.e || s.t)); const next = L.find(s => s.t > n.hm);
  if (cur) { const a = mins(cur.t), z = mins(cur.e || cur.t), k = z - mins(n.hm); return { s: cur, tag: '现在', cur, left: `还剩${k >= 60 ? Math.floor(k / 60) + '小时' + (k % 60 ? k % 60 + '分' : '') : k + '分钟'}`, p: z > a ? (mins(n.hm) - a) / (z - a) * 100 : 0 }; }
  if (next) { const k = mins(next.t) - mins(n.hm); return { s: next, tag: '下一站', left: (k >= 60 ? `${Math.floor(k / 60)}小时${k % 60 ? k % 60 + '分' : ''}` : k + '分钟') + '后' }; }
  return { s: L[L.length - 1], tag: '今天的行程走完了', end: 1 };
}

/* ---------- 汇率与分账（以“分”计算，避免误差） ---------- */
const toFen = (amt, cur, r) => Math.round(amt * 100 / (cur === 'CNY' ? 1 : r));
const fen = x => toFen(x.amt, x.cur, x.r);
const yuan = f => { const a = Math.abs(f); return (f < 0 ? '-' : '') + '¥' + (a / 100).toLocaleString('en-US', { minimumFractionDigits: a % 100 ? 2 : 0, maximumFractionDigits: 2 }); };
const conv = (f, c) => CUR[c].s + Math.round(f / 100 * rate[c]).toLocaleString('en-US');
const money = x => CUR[x.cur].s + (+x.amt).toLocaleString('en-US', { maximumFractionDigits: 2 });
function shares(f, who) { const n = who.length, q = Math.floor(f / n), r = f - q * n; return who.map((_, i) => q + (i < r ? 1 : 0)); }
const ci = x => Math.max(0, CATS.indexOf(x.c) < 0 ? 5 : CATS.indexOf(x.c));
function balance() {
  const b = [0, 0, 0, 0, 0, 0], spent = [0, 0, 0, 0, 0, 0], paid = [0, 0, 0, 0, 0, 0], cat = CATS.map(() => 0), mine = CATS.map(() => 0); let total = 0;
  for (const x of expenses()) { const f = fen(x), who = [...new Set(x.who || [])].filter(i => i >= 0 && i < 6).sort(); if (!who.length || !(x.by in b)) continue; b[x.by] += f; const s = shares(f, who); who.forEach((w, i) => { b[w] -= s[i]; if (x.k !== 't') { spent[w] += s[i]; if (w === me) mine[ci(x)] += s[i]; } }); if (x.k !== 't') { total += f; paid[x.by] += f; cat[ci(x)] += f; } }
  const pos = b.map((v, i) => [v, i]).filter(v => v[0] > 0).sort((a, c) => c[0] - a[0]), neg = b.map((v, i) => [-v, i]).filter(v => v[0] > 0).sort((a, c) => c[0] - a[0]), out = [];
  const small = 50;
  while (pos.length && neg.length) { const m = Math.min(pos[0][0], neg[0][0]); out.push({ from: neg[0][1], to: pos[0][1], f: m }); pos[0][0] -= m; neg[0][0] -= m; if (!pos[0][0]) pos.shift(); if (!neg[0][0]) neg.shift(); pos.sort((a, c) => c[0] - a[0]); neg.sort((a, c) => c[0] - a[0]); }
  return { b, spent, paid, total, out: out.filter(o => o.f >= small), cat, mine };
}


/* ---------- 图标 ---------- */
const I = {
  today: 'M12 21c4.500-4.300 7-7.700 7-11a7 7 0 1 0-14 0c0 3.300 2.500 6.700 7 11zM12 12.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5', plan: 'M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v11.500A1.500 1.500 0 0 1 19 20H5a1.500 1.500 0 0 1-1.500-1.500V7A1.500 1.500 0 0 1 5 5.500zM3.500 10h17M8 3.500v4M16 3.500v4M7.500 14h3M13.500 14h3', money: 'M4 7.500A2.500 2.500 0 0 1 6.500 5H17v3M4 7.500A2.500 2.500 0 0 0 6.500 10H20v9H6.500A2.500 2.500 0 0 1 4 16.500zM16 14.500h.5', check: 'M4 6.500l1.500 1.500L8.500 5M4 12.500l1.500 1.500l3-3M4 18.500l1.500 1.500l3-3M12 6.500h8M12 12.500h8M12 18.500h8', guide: 'M4 14.500V12a8 8 0 0 1 16 0v2.500M4 14.500A1.500 1.500 0 0 1 5.500 13H7v6.500H5.500A1.500 1.500 0 0 1 4 18zM20 14.500a1.500 1.500 0 0 0-1.500-1.500H17v6.500h1.500A1.500 1.500 0 0 0 20 18z',
  car: 'M5 11l1.600-4.300A2 2 0 0 1 8.500 5.500h7a2 2 0 0 1 1.900 1.200L19 11M4 11h16a1 1 0 0 1 1 1v5h-3M3 17v-5a1 1 0 0 1 1-1M3 17h3M9.500 17h5M6 17a1.700 1.700 0 1 0 3.500 0a1.700 1.700 0 0 0-3.500 0M14.500 17a1.700 1.700 0 1 0 3.500 0a1.700 1.700 0 0 0-3.500 0', walk: 'M13 4.500a1 1 0 1 0 .01 0M12.500 8.500L9 10.500l-1 3.500M12.500 8.500l-1.500 6l3.500 2.500l.8 4M11 14.500L9.500 18l-3 2.500M12.500 8.500l2 2.500l3 .8', metro: 'M7.500 4h9A2.500 2.500 0 0 1 19 6.500V14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6.500A2.500 2.500 0 0 1 7.500 4zM5 11h14M12 4v7M8.500 14h.01M15.500 14h.01M8 17l-2 3.500M16 17l2 3.500', ship: 'M4 14.500l1.500 4.500M20 14.500L18.500 19M12 3.500V6M6.500 13V7.500A1.500 1.500 0 0 1 8 6h8a1.500 1.500 0 0 1 1.500 1.500V13M3.500 14.500L12 11.500l8.500 3M3 20.500q2.250-1.500 4.500 0t4.500 0t4.500 0t4.500 0', pin: 'M12 21c4.500-4.300 7-7.700 7-11a7 7 0 1 0-14 0c0 3.300 2.500 6.700 7 11z',
  map: 'M9 4.500L3.500 6.500v13L9 17.500l6 2l5.500-2v-13L15 6.500zM9 4.500v13M15 6.500v13', info: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M12 11v5.500M12 7.700v.1', x: 'M6 6l12 12M18 6L6 18', home: 'M4 11.500L12 4.500l8 7M6 10v9.500h12V10M10 19.500V14h4v5.500', tick: 'M5 12.500l4.500 4.500L19 7.500', plus: 'M12 5v14M5 12h14', chev: 'M9 5.500l6.500 6.500L9 18.500', down: 'M5.500 9l6.500 6.500L18.500 9', bell: 'M6 16.500V11a6 6 0 1 1 12 0v5.500l1.500 1.500h-15zM10 20.500q2 1.300 4 0', clock: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M12 7v5.200l3.300 2', bed: 'M3.500 19V6M3.500 16h17M20.500 19v-5.500A3 3 0 0 0 17.500 10.500H11V16M7 13.200a1.700 1.700 0 1 0 0-3.400a1.700 1.700 0 0 0 0 3.400', arrow: 'M4 12h15M13 6l6 6l-6 6', trash: 'M5 7h14M10 4h4M7 7l.8 12.500h8.400L17 7M10.500 11v5M13.500 11v5', back: 'M5 5.500V10h4.500M5.600 10A7.500 7.500 0 1 1 5 14.500', fwd: 'M19 5.500V10h-4.500M18.400 10A7.500 7.500 0 1 0 19 14.500', share: 'M12 15V4M8 7.500L12 3.500l4 4M6 11.500H5V20h14v-8.500h-1', save: 'M12 4v11M8 11.500l4 4l4-4M5 19.500h14', note: 'M5 5h14v10l-4 4H5zM15 19v-4h4M8.500 9.500h7M8.500 13h4',
  c0: 'M7 4v6.500a2 2 0 0 0 4 0V4M9 4v16M17 20v-7.500M17 12.500c-2 0-2.500-1.500-2.500-4S15.500 4 17 4z', c1: 'M5 11l1.600-4.300A2 2 0 0 1 8.500 5.500h7a2 2 0 0 1 1.900 1.200L19 11M4 11h16v6H4zM6.500 17v2M17.500 17v2M7.500 14h.01M16.500 14h.01', c2: 'M4 8h16v3a1.500 1.500 0 0 0 0 3v3H4v-3a1.500 1.500 0 0 0 0-3zM14 8v9', c3: 'M6 8.500h12l1 11H5zM9 8.500V7a3 3 0 0 1 6 0v1.500', c4: 'M3.500 19V6M3.500 16h17M20.500 19v-5.500A3 3 0 0 0 17.500 10.500H11V16M7 13.200a1.700 1.700 0 1 0 0-3.400a1.700 1.700 0 0 0 0 3.400', c5: 'M6 12h.01M12 12h.01M18 12h.01', pay: 'M4 8.500h13M13.500 5l3.500 3.500l-3.500 3.500M20 15.500H7M10.500 12L7 15.500l3.500 3.500'
};
const svg = (k, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
const PLAY = '<svg class="i f" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.800v14.400a.8.800 0 0 0 1.200.7l11.300-7.200a.8.800 0 0 0 0-1.400L9.200 4.100a.8.800 0 0 0-1.200.7z"/></svg>', PAUSE = '<svg class="i f" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500h2.500A1 1 0 0 1 10.500 5.500v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM14.500 4.500H17a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-2.500a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z"/></svg>';
const mode = s => { const l = s.l || ''; return /步行/.test(l) ? 'walk' : /号线|地铁/.test(l) ? 'metro' : /船/.test(l) ? 'ship' : /打车|车/.test(l) ? 'car' : 'pin'; };
const av = i => `<i class="av c${i}" style="font-style:normal" aria-hidden="true">${esc([...pname(i)].pop())}</i>`;
const artOf = s => 'img/' + (s && s.a || ['jfb', 'hyd', 'wujiang', 'sanqiao', 'liangjiang', 'fly'][(s ? s.d : shown()) - 1]) + '.webp';
const G = id => D.guides.find(g => g.id === id);
const pendingBook = () => D.book.filter(x => !get('h:' + x.id) && !get('c:' + x.id, x.ok)).concat(items('i:').filter(x => x.l === 'book' && !get('c:' + x.id, 0)));

/* ---------- 画面 ---------- */
const V = {};
const meBtn = () => `<button class="me" data-a="settings" aria-label="家人与设置">${av(me ?? 0)}<i class="dot ${sync.status}"></i></button>`;
const head = (t, x = '') => `<header class="top"><h1>${t}</h1>${x || meBtn()}</header>`;
const strip = (d, act = 'day') => `<div class="stick"><div class="days">${D.days.map(x => `<button class="day ${x.d === d ? 'on' : ''} ${x.d === now().day ? 'now' : ''} ${x.d < now().day ? 'gone' : ''}" data-a="${act}" data-v="${x.d}" aria-label="${x.date}周${x.w}"${x.d === d ? ' aria-current="true"' : ''}>周${x.w}<b class="num">${x.d}</b></button>`).join('')}</div></div>`;
const W = window.WX, wcell = d => { const C = W.cells(wx, d, stops(d)); return d < now().day && C.length < 6 ? [] : C; }, nightly = h => h < 7 || h >= 18, tmp = d => D.days[d - 1].tmp.replace('-', '到');
function weather(d) { const C = wcell(d); return C.length ? W.brief(C) : tmp(d); }
const wago = () => { if (!wx.at) return '还没有更新'; const m = Math.round((Date.now() - wx.at) / 6e4); return m < 2 ? '刚刚更新' : m < 60 ? `${m}分钟前更新` : m < 1440 ? `${Math.floor(m / 60)}小时前更新` : `${Math.floor(m / 1440)}天前更新`; };
const hourNow = d => { const n = now(); return d === n.day ? +n.hm.slice(0, 2) : -1; };
function hours(C, d) {
  const nh = hourNow(d), seg = []; C.forEach((c, i) => { const l = seg[seg.length - 1]; if (l && l.s === (c.s && c.s.id)) l.n++; else seg.push({ s: c.s && c.s.id, t: c.s && c.s.n, n: 1, i }); });
  return `<div class="hrs" data-d="${d}" tabindex="0" aria-label="每小时天气"><div class="hg num" style="grid-template-columns:repeat(${C.length},${C.length < 8 ? 'minmax(3.9rem,1fr)' : '3.9rem'})">${C.map((c, i) => `<div class="hc ${c.h === nh ? 'on' : c.h < nh ? 'ago' : ''}"><span>${c.h === nh ? '现在' : c.h + '点'}</span>${W.icon(c.k, nightly(c.h))}<b>${Math.round(c.t)}°</b>${C.some(q => q.r >= .1) ? `<small>${c.r >= .1 ? c.r + '毫米' : ''}</small>` : ''}</div>`).join('')}${seg.map(g => g.t ? `<div class="hs" style="grid-column:${g.i + 1}/span ${g.n}"><span>${esc(g.t)}</span></div>` : `<div style="grid-column:${g.i + 1}/span ${g.n}"></div>`).join('')}</div></div>`;
}
function wcard(d) {
  const C = wcell(d), L = stops(d), x = D.days[d - 1];
  if (!C.length) return `<section class="wc"><button class="wt" data-a="wx" data-v="${d}"><span class="g"><b>${x.date}大约${tmp(d)}</b><small>${d < now().day ? '这一天已经过去了' : '还没抓到预报，连上网络会自动更新'}</small></span>${svg('chev', 'chev')}</button></section>`;
  const nh = hourNow(d), c = C.find(c => c.h === nh), o = W.outfit(C, L), zs = [...new Set((c ? [c] : C.filter(c => c.h > 7 && c.h < 22)).map(c => W.Z[c.z][0]))].join('、');
  return `<section class="wc"><button class="wt" data-a="wx" data-v="${d}">${W.icon(c ? c.k : W.main(C), c && nightly(c.h))}<span class="g"><b class="num">${c ? `现在${Math.round(c.t)}℃，体感${Math.round(c.f)}℃` : W.brief(C)}</b><small>${c ? `${zs}，今天${W.span(C)}` : zs}</small></span>${svg('chev', 'chev')}</button>${hours(C, d)}<button class="wo" data-a="wx" data-v="${d}">${W.art(o.wear[0].i)}<span class="g"><b>${o.head}</b><small>看整天天气和要带的东西</small></span></button></section>`;
}
const gone = (s, n) => s.d < n.day || (s.d === n.day && (s.e || s.t) <= n.hm);
const stay = s => { if (!s.e) return ''; const k = mins(s.e) - mins(s.t), h = Math.floor(k / 60), m = k % 60; return k > 0 ? '约' + (h ? h + (m === 30 ? '个半小时' : '小时') : '') + (m && m !== 30 || (m === 30 && !h) ? m + '分钟' : '') : ''; };
function line(L, n, cur) {
  return `<ol class="tl">${L.map((s, i) => `<li>${i ? `<div class="leg"><i></i><span>${svg(mode(s))}${esc(s.l)}</span></div>` : ''}<button class="stop ${cur && cur.id === s.id ? 'cur' : gone(s, n) ? 'past' : ''}" data-a="stop" data-v="${s.id}"><span class="tm num">${esc(s.t)}</span><span class="nd"><i></i></span><span class="nm">${esc(s.n)}${stay(s) ? `<small class="num">${stay(s)}</small>` : ''}</span>${s.g && G(s.g) ? `<img src="img/t/${s.a || s.g}.webp" alt="" width="58" height="58" loading="lazy" decoding="async">` : ''}</button></li>`).join('')}</ol>`;
}
V.today = () => {
  const d = shown(), n = now(), x = D.days[d - 1], f = focus(d), s = f.s, L = stops(d), pend = pendingBook(), soon = pend.filter(b => !b.due || b.due <= Math.max(1, n.day) + 1), next = d === n.day && d < 6 ? stops(d + 1)[0] : null, g = s && s.g && G(s.g);
  return `<div class="hero"><img src="${artOf(s)}" alt=""><canvas aria-hidden="true" data-fx="${s && /sanqiao|xiannv/.test(s.a || '') ? 'snow' : 'glow'}"></canvas><div class="hd"><p><b>${x.date} 周${x.w}</b>${weather(d)}</p>${meBtn()}</div></div><div class="paper"><h1>${x.title}</h1>${strip(d)}` +
  (s ? `<section class="focus"><p class="st8 ${f.cur ? 'live' : ''}"><i></i>${f.tag}<span class="r num">${f.left || ''}</span></p><h2>${esc(s.n)}</h2><p class="meta">${svg('clock')}<span class="num">${esc(s.t)}${s.e ? '到' + esc(s.e) : ''}</span></p>${s.how ? `<p class="meta">${svg(mode(s))}<span>${esc(s.how)}</span></p>` : ''}${f.p != null ? `<div class="prog"><i style="width:${f.p}%"></i></div>` : ''}<div class="act"><button class="go" data-a="drv" data-v="${s.id}">${svg('car')}给司机看</button>${g ? `<button class="sq" data-a="play" data-v="${g.id}" data-lab="1">${svg('guide')}讲解</button>` : ''}<button class="sq" data-a="stop" data-v="${s.id}">${svg('info')}详情</button></div></section>` : '') + wcard(d) +
  (x.tip ? `<p class="tip">${svg('bell')}<span>${x.tip}</span></p>` : '') +
  `<div class="duo"><button class="tile" data-a="home" data-v="${d === 3 ? 'hotel' : 'home'}">${svg('bed')}<span>回住处<small>${d === 3 ? '九黎大酒店' : '恒通云鼎B栋'}</small></span></button><button class="tile" data-a="newx">${svg('money')}<span>记一笔<small>自动换算</small></span></button></div>` +
  (soon.length ? `<button class="note" data-a="todo">${svg('check')}<span>还有${soon.length}件事要先订好<small>${esc(soon[0].n)}</small></span>${svg('chev', 'chev')}</button>` : '') + installNote() +
  `<div class="h2"><h2>${d === n.day ? '今天的路线' : '这天的路线'}</h2><span class="sub num">${L.length}站</span></div>${L.length ? line(L, n, f.cur || (d === n.day && !f.end ? s : null)) : '<p class="empty">这一天还没有行程，到“行程”里新增。</p>'}` +
  (next ? `<div class="h2"><h2>明天</h2><button class="lnk" data-a="day" data-v="${d + 1}">看整天</button></div><div class="card"><button class="row" data-a="stop" data-v="${next.id}"><span class="ic">${svg('clock')}</span><span class="g"><b style="font-weight:600">${esc(next.t)} ${esc(next.n)}</b><small>${esc(D.days[d].tip)}</small></span>${svg('chev', 'chev')}</button></div>` : '') + '</div>';
};
const isOpen = d => ui.open[d] ?? !(now().day <= 6 && d < now().day);
V.plan = () => { const n = now(); return head('行程') + strip(Math.min(6, Math.max(1, n.day)), 'jump') + D.days.map(x => { const L = stops(x.d), o = isOpen(x.d); return `<section id="pd${x.d}" data-day="${x.d}"><button class="ban" data-a="fold" data-v="${x.d}" aria-expanded="${o}"><img src="${artOf({ d: x.d })}" alt="" loading="lazy" decoding="async"><span><b>${x.title}</b>${x.date} 周${x.w}，${L.length}站</span>${svg('down')}</button>${o ? line(L, n) + (x.stay ? `<p class="stay">${svg('bed')}住${x.stay}</p>` : '') + `<button class="addl" data-a="newstop" data-v="${x.d}">${svg('plus')}新增一站</button>` : ''}</section>`; }).join(''); };
V.money = () => {
  const { b, spent, paid, total, out, cat, mine } = balance(), L = expenses(), my = ui.scope === 'me', t = my ? spent[me] : total, C = my ? mine : cat; let last = null;
  const show = my ? L.filter(x => x.by === me || x.who.includes(me)) : L, mx = Math.max(...spent, 1);
  return head('记账') + `<section class="ledger"><div class="seg" role="group" aria-label="查看范围"><button class="${my ? '' : 'on'}" data-a="scope" data-v="all" aria-pressed="${!my}">全家</button><button class="${my ? 'on' : ''}" data-a="scope" data-v="me" aria-pressed="${my}">只看我</button></div><p class="lb">${my ? '我的花费' : '全家总花费'}</p><p class="tot num">${yuan(t)}</p><p class="cv"><span class="num">约${conv(t, 'TWD')}</span><span class="num">约${conv(t, 'MYR')}</span></p>${t ? `<div class="cat" aria-hidden="true">${C.map((v, i) => v ? `<i class="k${i}" style="flex:${v}"></i>` : '').join('')}</div><p class="lg">${C.map((v, i) => v ? `<span class="num"><i class="k${i}"></i>${CATS[i]} ${yuan(Math.round(v / 100) * 100)}</span>` : '').join('')}</p>` : ''}${my && L.length ? `<p class="lb" style="margin-top:14px">我先付了${yuan(paid[me])}，${b[me] >= 50 ? `还要收${yuan(b[me])}` : b[me] <= -50 ? `还要付${yuan(-b[me])}` : '已经两清'}</p>` : ''}<div class="btns" style="margin-top:18px"><button class="btn p" data-a="newx">记一笔</button><button class="btn" data-a="settle">${out.length ? `结清（${out.length}笔）` : '结清'}</button></div></section>` +
  (!L.length ? `<div class="empty" style="padding-top:44px"><img src="img/t/huoguo.webp" alt=""><b>还没有账目</b>付了钱就点“记一笔”，全家都会看到。</div>` : !my ? `<div class="h2"><h2>每个人</h2><span class="sub">花费与该收该付</span></div><div class="card">${b.map((v, i) => `<div class="row" style="--in:64px">${av(i)}<span class="g">${esc(pname(i))}<div class="mb"><i class="c${i}" style="width:${spent[i] / mx * 100}%"></i></div></span><span class="r num">${yuan(spent[i])}<small class="${v >= 50 ? 'pos' : v <= -50 ? 'neg' : ''}">${v >= 50 ? '应收' + yuan(v) : v <= -50 ? '应付' + yuan(-v) : '两清'}</small></span></div>`).join('')}</div>` : '') +
  show.map(x => { const h = x.d !== last ? `${last !== null ? '</div>' : ''}<div class="h2"><h2>${x.d >= 1 && x.d <= 6 ? D.days[x.d - 1].date : x.d < 1 ? '出发前' : '回家后'}</h2><span class="sub num">${yuan(show.filter(q => q.d === x.d && q.k !== 't').reduce((a, q) => a + fen(q), 0))}</span></div><div class="card">` : ''; last = x.d; return h + `<button class="row" style="--in:68px" data-a="editx" data-v="${x.id}"><span class="ic">${svg(x.k === 't' ? 'pay' : 'c' + ci(x))}</span><span class="g">${x.k === 't' ? `${esc(pname(x.by))}还给${esc(pname(x.who[0]))}` : esc(x.n || x.c)}<small>${x.k === 't' ? '还款，点一下可以取消' : `${esc(pname(x.by))}付，${x.who.length === 6 ? '全家分' : x.who.map(i => esc(pname(i))).join('、') + '分'}`}</small></span><span class="r num"><b style="font-weight:600">${money(x)}</b>${x.cur !== 'CNY' ? `<small>${yuan(fen(x))}</small>` : ''}</span></button>`; }).join('') + (show.length ? '</div>' : '');
};
V.list = () => {
  const bk = ui.list === 'book', own = items('i:').filter(x => x.l === (bk ? 'book' : 'pack')).sort((a, b) => a.at - b.at), L = (bk ? D.book : D.pack).filter(x => !get('h:' + x.id)).concat(own);
  const key = x => bk ? 'c:' + x.id : `c:${x.id}:${me ?? 0}`, on = x => !!get(key(x), x.ok || 0), A = L.filter(x => !on(x)), B = L.filter(on), p = L.length ? B.length / L.length : 0, n = Math.max(0, now().day);
  if (bk) A.sort((a, b) => (a.due || 9) - (b.due || 9));
  const done = x => bk ? [] : NAMES.map((_, i) => i).filter(i => i !== me && get(`c:${x.id}:${i}`, 0));
  const row = x => `<div class="row ${on(x) ? 'done' : ''}" style="--in:54px"><button class="g" style="display:flex;align-items:center;gap:12px;min-height:40px" data-a="tick" data-k="${key(x)}" data-v="${on(x) ? 0 : 1}" role="checkbox" aria-checked="${on(x)}"><i class="box">${svg('tick')}</i><span style="flex:1;text-wrap:pretty">${esc(x.n)}${done(x).length ? `<span class="did" role="img" aria-label="${esc(done(x).map(pname).join('、'))}也放好了">${done(x).map(av).join('')}<small>也放好了</small></span>` : ''}</span></button>${ui.edit ? `<button class="del" data-a="delitem" data-v="${x.id}" aria-label="删除${esc(x.n)}">${svg('trash')}</button>` : x.due && !on(x) ? `<span class="due">${x.due <= n + 1 ? '尽快' : `1/${x.due}前`}</span>` : ''}</div>`;
  return head('清单') + `<div class="pad"><div class="seg"><button class="${bk ? 'on' : ''}" data-a="lst" data-v="book" aria-pressed="${bk}">预订</button><button class="${bk ? '' : 'on'}" data-a="lst" data-v="pack" aria-pressed="${!bk}">行李</button></div></div><div class="ringw"><div class="ring num"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32"/><circle class="v" cx="36" cy="36" r="32" stroke-dasharray="201" stroke-dashoffset="${201 - 201 * p}"${p ? '' : ' style="opacity:0"'}/></svg><span>${B.length}/${L.length}</span></div><p style="line-height:1.45"><b style="font:600 1.25rem/1.4 var(--serif)">${A.length ? (bk ? `还有${A.length}件要办` : `还有${A.length}样没放`) : bk ? '全部办好了' : '行李齐了'}</b><br><span class="sub">${bk ? '全家共用，谁办好谁打勾' : `${esc(pname(me ?? 0))}勾自己的，家人放好了会显示头像`}</span></p></div>` +
  (A.length ? `<div class="h2" style="padding-top:10px"><h2>待办</h2><button class="lnk" data-a="edit">${ui.edit ? '完成' : '编辑'}</button></div><div class="card">${A.map(row).join('')}</div>` : '') + `<button class="addl" style="margin-top:12px" data-a="newitem">${svg('plus')}新增一项</button>` +
  (B.length ? `<div class="h2"><h2>已完成</h2><button class="lnk" data-a="showdone">${ui.showDone ? '收起' : `显示${B.length}项`}</button></div>${ui.showDone ? `<div class="card">${B.map(row).join('')}</div>` : ''}` : '');
};
V.guide = () => {
  const d = shown(), f = D.guides.find(g => g.day >= d && !heard.includes(g.id)) || D.guides.find(g => !heard.includes(g.id)) || D.guides[0];
  return head('讲解') + `<div class="feat"><img src="img/${f.id}.webp" alt=""><button class="bt" data-a="guide" data-v="${f.id}"><small>${isOn(f.id) ? '正在播放' : heard.length ? '接着听' : '从这里开始'}</small><b>${f.name}</b><small>${D.days[f.day - 1].date}，约1分钟</small></button><button class="pl" data-a="play" data-v="${f.id}" aria-label="播放${f.name}">${isOn(f.id) ? PAUSE : PLAY}</button></div>` +
  D.days.map(x => { const L = D.guides.filter(g => g.day === x.d); return L.length ? `<div class="h2"><h2>${x.date}</h2><span class="sub">${x.title}</span></div><div class="grid">${L.map(g => `<div class="cov"><button class="o" data-a="guide" data-v="${g.id}"><img src="img/${g.id}.webp" alt="" loading="lazy" decoding="async"><b>${g.name}</b><small>${heard.includes(g.id) ? svg('tick') + '听过了' : '约1分钟'}</small></button><button class="pl" data-a="play" data-v="${g.id}" aria-label="播放${g.name}">${isOn(g.id) ? PAUSE : PLAY}</button></div>`).join('')}</div>` : ''; }).join('') + `<p class="sub" style="padding:26px 20px 0;text-wrap:balance">讲解是电脑合成的声音，没有网络也能听。传说和数字各处说法不一，以现场介绍为准。</p>`;
};
let ask = null; const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const framed = (() => { try { return self !== top; } catch (e) { return true; } })();
/* ---------- 网址：iPhone 主屏幕版的资料和 Safari 分开存放，所以把“我是谁”留在网址里，装好后不用再选一次 ---------- */
const HOME = 'https://franco9298-afk.github.io/chongqing-trip/';
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function keepUrl() {
  if (framed) return; const keep = ios && !standalone() && me != null; if (keep) document.querySelector('link[rel=manifest]')?.remove();
  try { history.replaceState(history.state, '', location.pathname + (keep ? '#m=' + me : '')); } catch (e) {}
}
function adopt() { const m = new URLSearchParams(location.hash.slice(1)).get('m'); if (me == null && standalone() && /^[0-5]$/.test(m || '')) { me = +m; LS.set('me', me); } keepUrl(); }
const installNote = () => standalone() || framed || LS.get('noinst') ? '' : `<button class="note" data-a="install">${svg('save')}<span>放到手机主屏幕<small>没有网络也能打开</small></span>${svg('chev', 'chev')}</button>`;

/* ---------- 弹出页 ---------- */
const xb = '<button class="xb" data-a="close" aria-label="关闭"><span>' + svg('x') + '</span></button>';
const sheet = (t, body, foot = '') => `<div class="mask" data-a="mask"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="grab"></div><div class="sh"><h2>${esc(t)}</h2>${xb}</div><div class="sc">${body}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</section></div>`;
const picSheet = (t, img, body, foot = '') => `<div class="mask" data-a="mask"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="pic"><div class="grab"></div><img src="${img}" alt="">${xb}<h2>${esc(t)}</h2></div><div class="sc">${body}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</section></div>`;
const errBox = () => ui.err ? `<p class="err" role="alert">${ui.err}</p>` : '';
const S = {};
S.stop = id => {
  const s = stops().find(x => x.id === id); if (!s) return ''; const x = D.days[s.d - 1], g = G(s.g);
  const row = (i, v) => v ? `${svg(i)}<p>${v}</p>` : '', t = v => esc(v).replace(/\n/g, '<br>');
  return picSheet(s.n, artOf(s), `<div class="facts">${row('clock', `<b class="num">${esc(s.t)}${s.e ? '到' + esc(s.e) : ''}</b>，${x.date} 周${x.w}`)}${row(mode(s), t(s.how))}${row('note', t(s.note))}${row('pin', s.place ? `<b>${t(s.place)}</b>${s.addr ? '<br>' + t(s.addr) : ''}` : t(s.addr))}</div><div class="btns">${s.place ? `<button class="btn" data-a="map" data-v="${esc(s.place)}">高德地图</button>` : ''}${g ? `<button class="btn" data-a="guide" data-v="${g.id}">听讲解</button>` : ''}<button class="btn" data-a="editstop" data-v="${s.id}">修改</button></div>`, s.place ? `<button class="go" data-a="drv" data-v="${s.id}">${svg('car')}给司机看</button>` : '');
};
S.editstop = () => {
  const f = ui.form; return sheet(f.id ? '修改行程' : '新增一站', `<form id="ff" data-f="stop">${errBox()}<label class="fld"><span>名称</span><input name="n" value="${esc(f.n)}" maxlength="40" placeholder="例如：长江索道"></label><label class="fld"><span>日期</span><select name="d">${D.days.map(x => `<option value="${x.d}"${x.d === +f.d ? ' selected' : ''}>${x.date} 周${x.w}</option>`).join('')}</select></label><div class="two"><label class="fld"><span>开始</span><input type="time" name="t" value="${esc(f.t)}"></label><label class="fld"><span>结束</span><input type="time" name="e" value="${esc(f.e)}"></label></div><label class="fld"><span>怎么去</span><textarea name="how" maxlength="300" placeholder="例如：打车10分钟">${esc(f.how)}</textarea></label><label class="fld"><span>备注</span><textarea name="note" maxlength="500">${esc(f.note)}</textarea></label><label class="fld"><span>地点名称，给司机看</span><input name="place" value="${esc(f.place)}" maxlength="60"></label><label class="fld"><span>详细地址</span><input name="addr" value="${esc(f.addr)}" maxlength="100"></label>${f.id ? '<button class="btn d" style="width:100%" type="button" data-a="delstop">删除这一站</button>' : ''}</form>`, `<button class="go" type="submit" form="ff">保存，全家同步</button>`);
};
S.x = () => {
  const f = ui.form, P = (act, on) => NAMES.map((_, i) => `<button type="button" class="pk ${on(i) ? 'on' : ''}" data-a="${act}" data-v="${i}" aria-pressed="${on(i)}">${av(i)}<span>${esc(pname(i))}</span></button>`).join('');
  return sheet(f.id ? '修改账目' : '记一笔', `<form id="ff" data-f="x"><div class="seg" role="group" aria-label="币种">${Object.entries(CUR).map(([k, c]) => `<button type="button" class="${f.cur === k ? 'on' : ''}" data-a="xcur" data-v="${k}" aria-pressed="${f.cur === k}">${c.n}</button>`).join('')}</div><label class="amt"><b>${CUR[f.cur].s}</b><input name="amt" inputmode="decimal" autocomplete="off" placeholder="0" maxlength="10" value="${esc(f.amt)}" aria-label="金额" style="--n:${Math.max(1, String(f.amt).length)}"></label><p class="hint num" style="white-space:normal" id="xh">${xhint()}</p>${errBox()}<div class="cats" role="group" aria-label="类别">${CATS.map((c, i) => `<button type="button" class="ct ${f.c === c ? 'on' : ''}" data-a="xcat" data-v="${c}" aria-pressed="${f.c === c}"><span class="ic">${svg('c' + i)}</span>${c}</button>`).join('')}</div><label class="fld"><span>内容，可以不填</span><input name="n" maxlength="40" value="${esc(f.n)}" placeholder="例如：火锅晚餐"></label><span class="lab">谁付的钱</span><div class="pick">${P('xby', i => f.by === i)}</div><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="lab">谁来分摊</span><button type="button" class="lnk" data-a="xall">${f.who.length === 6 ? '全部取消' : '全家分'}</button></div><div class="pick" style="margin-top:4px">${P('xwho', i => f.who.includes(i))}</div>${f.id ? '<button type="button" class="btn d" style="width:100%" data-a="delx">删除这笔账</button>' : ''}</form>`, `<button class="go" type="submit" form="ff">保存</button>`);
};
const num = v => { const n = parseFloat(String(v).replace(/[，,\s]/g, '').replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248))); return isFinite(n) ? n : 0; };
function xhint() {
  const f = ui.form, a = num(f.amt); if (!(a > 0)) return f.cur === 'CNY' ? '输入金额后会自动换算' : `1人民币约${(+f.r[f.cur]).toFixed(f.cur === 'TWD' ? 2 : 3)}${CUR[f.cur].n}`;
  const v = toFen(a, f.cur, f.r[f.cur]), k = f.who.length, p = [];
  if (f.cur !== 'CNY') p.push('约' + yuan(v)); if (f.cur !== 'TWD') p.push('约' + CUR.TWD.s + Math.round(v / 100 * f.r.TWD).toLocaleString('en-US')); if (f.cur !== 'MYR') p.push('约' + CUR.MYR.s + Math.round(v / 100 * f.r.MYR).toLocaleString('en-US'));
  return p.join('，') + (k ? `，每人${yuan(Math.round(v / k))}` : '');
}
S.settle = () => { const { out } = balance(); return sheet(out.length ? '这样付就两清' : '已经两清', out.length ? `<p class="sub" style="margin:0 2px 14px">照这${out.length}笔付就好，付完点“已付”。零头不到五毛的不算。</p><div class="card">${out.map((o, i) => `<div class="row stl" style="min-height:76px"><span class="g"><span class="flow">${av(o.from)}${svg('arrow')}${av(o.to)}</span><small class="num" style="margin-top:6px;white-space:normal">${esc(pname(o.from))}付给${esc(pname(o.to))}</small></span><span class="r num"><b style="font-weight:600">${yuan(o.f)}</b><small>约${conv(o.f, 'TWD')}</small><small>约${conv(o.f, 'MYR')}</small></span><button class="btn s" style="flex:none;min-width:58px;min-height:46px" data-a="paid" data-v="${i}">已付</button></div>`).join('')}</div>` : '<div class="empty"><img src="img/t/liangjiang.webp" alt=""><b>没有人欠钱</b>目前没有人需要付钱给别人。</div>'); };
S.item = () => sheet(ui.list === 'book' ? '新增待办' : '新增行李', `<form id="ff" data-f="item">${errBox()}<label class="fld"><span>内容</span><input name="n" maxlength="50" placeholder="${ui.list === 'book' ? '例如：订早餐' : '例如：保温杯'}"></label></form>`, `<button class="go" type="submit" form="ff">加入清单</button>`);
const SPD = [1, .85, 1.15], SN = { 1: '标准', .85: '慢速', 1.15: '快速' };
S.guide = id => { const g = G(id), on = au.id === id, t = on ? A.currentTime : 0, i = D.guides.indexOf(g), nx = D.guides[i + 1]; return picSheet(g.name, `img/${id}.webp`, `<div class="rng"><span class="num" id="tm">${clock(t)}</span><input type="range" id="seek" min="0" max="${g.dur}" step="0.1" value="${t}" aria-label="播放进度"><span class="num">${clock(g.dur)}</span></div><div class="ctl"><button class="sk" data-a="skip" data-v="-10" aria-label="后退10秒">${svg('back')}10秒</button><button class="pl" data-a="play" data-v="${id}" aria-label="${isOn(id) ? '暂停' : '播放'}">${isOn(id) ? PAUSE : PLAY}</button><button class="sk" data-a="skip" data-v="10" aria-label="前进10秒">${svg('fwd')}10秒</button></div><div class="btns" style="margin-top:10px"><button class="btn" data-a="speed">语速 ${SN[LS.get('spd', 1)]}</button><button class="btn" data-a="cont" aria-pressed="${!!LS.get('cont')}">连播 ${LS.get('cont') ? '开' : '关'}</button></div><div class="script" id="script">${g.sent.map((s, k) => `<span data-a="sent" data-v="${k}">${s}</span>`).join('')}</div>${nx ? `<button class="note" style="width:100%;margin:12px 0 0" data-a="guide" data-v="${nx.id}">${svg('guide')}<span>下一段<small>${nx.name}</small></span>${svg('chev', 'chev')}</button>` : ''}`); };
const ST = { ok: '已和家人同步', busy: '正在同步', offline: '没有连上，资料先存在这台手机', off: '正在准备连线' };
const theme = () => LS.get('theme', 'auto');
const VER = 9;
/* 谁正开着、内容是不是和我一样 */
function peers() {
  const L = sync.online(), who = [...new Set(L.filter(p => p.me != null).map(p => p.me))].sort(), nm = who.map(i => i === me ? pname(i) + '的另一台' : pname(i)).join('、');
  if (sync.status === 'offline' || sync.status === 'off') return '连上后会自动补齐'; if (!who.length) return '现在没有别人开着，打开后会自动补齐';
  return L.every(p => p.same) ? `${nm}也开着，内容完全一样` : `正在和${nm}对齐内容`;
}
S.settings = () => sheet('家人与设置', `<div class="card"><div class="row"><span class="g"><b style="font-weight:600" id="stx">${ST[sync.status]}</b><small id="peers" style="white-space:normal">${esc(peers())}</small></span><button class="btn" style="flex:none;min-height:46px" data-a="resync">重新连接</button></div><button class="row" data-a="invite"><span class="ic">${svg('share')}</span><span class="g">邀请家人<small>传网址过去，选自己是哪一位就连上</small></span>${svg('chev', 'chev')}</button></div>
<div class="card" style="margin-top:12px"><div class="row"><span class="g"><b class="num" style="font-weight:600">${fresh ? '新版准备好了' : `版本 ${VER}`}</b><small>更新后，账目、行程和清单都会保留</small></span><button class="btn" style="flex:none;min-height:46px" data-a="update">${fresh ? '立刻更新' : '更新到新版'}</button></div></div>
<div class="h2" style="padding:26px 2px 10px"><h2>显示</h2></div><span class="lab">字体大小</span><div class="seg"><button data-a="size" data-v="0" class="${LS.get('big') ? '' : 'on'}">标准</button><button data-a="size" data-v="1" class="${LS.get('big') ? 'on' : ''}">大字</button></div><span class="lab" style="margin-top:16px">外观</span><div class="seg">${[['auto', '跟随手机'], ['light', '浅色'], ['dark', '深色']].map(([k, n]) => `<button data-a="theme" data-v="${k}" class="${theme() === k ? 'on' : ''}">${n}</button>`).join('')}</div>
<div class="h2" style="padding:28px 2px 10px"><h2>家人称呼</h2><span class="sub">改了大家都看到</span></div><div class="card">${NAMES.map((n, i) => `<label class="row" style="--in:64px">${av(i)}<input data-c="name" data-v="${i}" value="${esc(pname(i))}" maxlength="8" aria-label="${n}的称呼" style="flex:1;min-width:0;min-height:44px;border:0;background:none;outline-offset:4px;border-radius:6px;font-size:1.0625rem">${i === me ? '<span class="sub">我</span>' : ''}</label>`).join('')}</div><button class="btn" style="width:100%;margin-top:10px" data-a="who">这台手机换人使用</button>
<div class="h2" style="padding:28px 2px 10px"><h2>汇率</h2><span class="sub num">${rate.at ? new Date(rate.at + 288e5).toISOString().slice(5, 10).replace('-', '月') + '日更新' : '出发前参考值'}</span></div><div class="card"><div class="row"><span class="g">1人民币换台币</span><span class="r num">${rate.TWD.toFixed(2)}</span></div><div class="row"><span class="g">1人民币换马币</span><span class="r num">${rate.MYR.toFixed(3)}</span></div></div>
<div class="h2" style="padding:28px 2px 10px"><h2>离线与备份</h2></div><div class="card"><div class="row"><span class="g">讲解录音<small id="off">${offline()}</small></span></div>${standalone() || framed ? '' : `<button class="row" data-a="install"><span class="g">放到主屏幕</span>${svg('chev', 'chev')}</button>`}<button class="row" data-a="export"><span class="g">导出备份<small>连不上网时，用微信传给家人</small></span>${svg('chev', 'chev')}</button><button class="row" data-a="import"><span class="g">导入备份<small>会自动合并，不会盖掉资料</small></span>${svg('chev', 'chev')}</button></div><input type="file" id="file" accept=".json,application/json" hidden>`);
S.wx = v => {
  const d = +v, C = wcell(d), L = stops(d), nh = hourNow(d), lab = h => h === 24 ? '12点' : h > 12 ? `${h - 12}点` : `${h}点`;
  const pick = `<div class="wd" role="group" aria-label="选日期">${D.days.map(x => { const c = wcell(x.d), t = c.map(q => q.t); return `<button class="${x.d === d ? 'on' : ''}" data-a="wday" data-v="${x.d}" aria-pressed="${x.d === d}" aria-label="${x.date}">${x.d === now().day ? '今天' : '周' + x.w}${c.length ? W.icon(W.main(c)) + `<span class="num">${Math.round(Math.max(...t))}°</span><small class="num">${Math.round(Math.min(...t))}°</small>` : '<small>还没有</small>'}</button>`; }).join('')}</div>`;
  if (!C.length) return sheet('天气和穿搭', pick + `<div class="empty"><b>${D.days[d - 1].date}大约${tmp(d)}</b>${d < now().day ? '这一天已经过去了。' : '还没抓到预报，连上网络会自动更新。'}</div>`);
  const o = W.outfit(C, L), T = C.map(c => c.t), a = Math.min(...T), b = Math.max(...T), R = Math.max(b - a, 3), X = h => (h - 6) / 18 * 100, Y = t => 78 - (t - a) / R * 52;
  let p = ''; C.forEach((c, i) => { const x = X(c.h), y = Y(c.t); if (!i) p = `M${x} ${y}`; else { const q = C[i - 1], m = (X(q.h) + x) / 2; p += `C${m} ${Y(q.t)} ${m} ${y} ${x} ${y}`; } });
  const hiC = C[T.indexOf(b)], loC = C[T.indexOf(a)], cur = C.find(c => c.h === nh), tag = (c, k) => `<span class="num ${k}" style="left:${Math.min(92, Math.max(8, X(c.h)))}%;top:${Y(c.t)}%">${Math.round(c.t)}℃</span>`;
  const curve = C.length < 2 ? '' : `<div class="wv"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9A23B" stop-opacity=".34"/><stop offset="1" stop-color="#E9A23B" stop-opacity="0"/></linearGradient></defs><path d="${p}V100H${X(C[0].h)}Z" fill="url(#wg)"/><path d="${p}" fill="none" stroke="#D98F2B" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>${cur ? `<i style="left:${X(cur.h)}%;top:${Y(cur.t)}%"></i>` : ''}${b - a >= 1 ? tag(hiC, 'up') + tag(loC, 'dn') : tag(hiC, 'up')}</div><div class="wa"><span>早上6点</span><span>中午</span><span>傍晚6点</span><span>半夜</span></div>`;
  return sheet('天气和穿搭', pick + `<p class="wh"><b>${W.brief(C)}</b><span>体感${o.mn === o.mx ? o.mn : `${o.mn}到${o.mx}`}℃</span><span>${o.head}</span></p><div class="card wp">${curve}${W.parts(C).map(q => `<div class="row">${W.icon(q.k, q.night)}<span class="g">${q.n}<small>${q.z}</small></span><span class="r num">${q.text}<small>${q.t}</small></span></div>`).join('')}</div>` +
  `<div class="wl">${hours(C, d)}</div>${C.some(c => c.n > 1) ? '<p class="sub" style="padding-top:10px">离这天还久，先看每6小时的预报，靠近时会变成每小时。</p>' : ''}` +
  `<div class="h2"><h2>穿什么</h2></div><div class="wg">${o.wear.map(q => `<div>${W.art(q.i)}<b>${q.n}</b><small>${q.w}</small></div>`).join('')}</div>` +
  (o.bring.length ? `<div class="h2"><h2>带什么</h2></div><div class="card wb">${o.bring.map(q => `<div class="row" style="--in:70px">${W.art(q.i)}<span class="g">${q.n}<small>${q.w}</small></span></div>`).join('')}</div>` : '') +
  `<div class="h2"><h2>爸妈留意</h2></div><div class="facts" style="padding-top:8px">${o.care.map(t => svg('bell') + `<p>${t}</p>`).join('')}</div><p class="sub" style="padding-top:22px">${wago()}。预报会变，出门前再看一眼。资料来自Open-Meteo和挪威气象局。</p>`);
};
S.install = () => { return sheet('放到主屏幕', `<div class="facts" style="padding-top:4px">${(ios ? [['share', '点 Safari 底部的“分享”按钮'], ['plus', '往下找到“添加到主屏幕”'], ['home', '以后从主屏幕打开，没有网络也能用']] : [['info', '点浏览器右上角的菜单'], ['plus', '选“安装应用”或“添加到主屏幕”'], ['home', '以后从主屏幕打开，没有网络也能用']]).map(([i, t]) => svg(i) + `<p>${t}</p>`).join('')}</div><p class="sub" style="margin-top:12px;text-wrap:balance">如果是在微信里打开的，请先选“在浏览器打开”。</p>`, `<button class="btn" data-a="noinst">不再提醒</button>${ask ? '<button class="btn p" data-a="doinst">安装</button>' : '<button class="btn p" data-a="close">知道了</button>'}`); };
function driver(p) { return `<div class="drv" role="dialog" aria-modal="true" aria-label="给司机看"><div style="display:flex;justify-content:flex-end;margin-right:-8px"><button class="xb" data-a="closedrv" aria-label="关闭"><span>${svg('x')}</span></button></div><p class="hi">师傅您好，请送我们到</p><p class="plc">${esc(p.place)}</p><p class="ad">${esc(p.addr)}</p><div class="sp"></div><div class="btns"><button class="btn" data-a="copy" data-v="${esc((p.addr || '').split('，')[0] + ' ' + p.place)}">复制地址</button><button class="btn p" data-a="map" data-v="${esc(p.place)}">高德地图</button></div></div>`; }
function welcome() {
  const H = k => `<div class="full"><div class="wel"><div class="hero"><img src="img/${k}.webp" alt=""></div><div class="paper">`;
  return H('jfb') + `<h1>你是哪一位？</h1><p class="lead">选好就连上全家的行程和账目。</p><div class="six">${NAMES.map((_, i) => `<button class="who ${ui.pick === i ? 'on' : ''}" data-a="pick" data-v="${i}" aria-pressed="${ui.pick === i}">${av(i)}<span>${esc(pname(i))}</span></button>`).join('')}</div>${ui.pick != null ? `<form data-f="me"><label class="fld"><span>我的称呼</span><input name="n" maxlength="8" value="${esc(pname(ui.pick))}"></label><button class="go" style="width:100%" type="submit">开始使用</button></form>` : ''}</div></div></div>`;
}

/* ---------- 绘制 ---------- */
const TABS = [['today', '今天', 'today'], ['plan', '行程', 'plan'], ['money', '记账', 'money'], ['list', '清单', 'check'], ['guide', '讲解', 'guide']];
let layerKey = '', backTo = null, armed = false;
let hx = {}; /* 逐时天气记得滑到哪里；第一次自动停在现在 */
function aim(root) { root.querySelectorAll('.hrs').forEach(e => { const k = e.dataset.d, c = e.querySelector('.on'); e.scrollLeft = hx[k] ?? (c ? Math.max(0, c.offsetLeft - 62) : 0); e.addEventListener('scroll', () => { hx[k] = e.scrollLeft; }, { passive: true }); }); }
function draw() { $('#view').innerHTML = V[ui.tab](); aim($('#view')); fx(); onScroll(); }
function paint(top) {
  draw(); const n = pendingBook().length;
  $('#tabs').innerHTML = TABS.map(([k, t, i]) => `<button class="t ${ui.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}"${ui.tab === k ? ' aria-current="page"' : ''}>${svg(i)}<span>${t}</span>${k === 'list' && n ? `<em aria-label="${n}项待办">${n}</em>` : ''}</button>`).join('');
  if (top) { scrollTo(0, 0); const v = $('#view'); v.classList.remove('sw'); void v.offsetWidth; v.classList.add('sw'); } layer(); mini();
}
function layer() {
  const need = me == null || ui.step === 'who', L = $('#layer'), sc = L.querySelector('.drv') || L.querySelector('.sc,.full'), y = sc ? sc.scrollTop : 0, key = need ? 'w' + ui.step : (ui.sheet ? ui.sheet.join() : '') + (ui.drv ? 'drv' : '');
  const a = document.activeElement, keep = a && L.contains(a) && a.name ? [a.name, a.selectionStart] : null, was = !!L.querySelector('.sheet');
  L.innerHTML = need ? welcome() : (ui.sheet ? S[ui.sheet[0]](ui.sheet[1]) : '') + (ui.drv ? driver(ui.drv) : '');
  aim(L); const open = !!L.innerHTML; document.body.classList.toggle('lock', open); for (const s of ['#view', '#tabs', '#mini']) $(s).inert = open;
  const n = L.querySelector('.drv') || L.querySelector('.sc,.full');
  if (key === layerKey) { if (n) n.scrollTop = y; if (keep) { const e = L.querySelector(`[name="${keep[0]}"]`); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(keep[1], keep[1]); } catch (_) {} } } }
  else { if (!was) L.querySelector('.mask')?.classList.add('anim'); if (open && !need) (L.querySelector('.drv .xb') || L.querySelector('.xb'))?.focus({ preventScroll: true }); if (!open && backTo) { document.querySelector(backTo)?.focus({ preventScroll: true }); backTo = null; } }
  if (open && !need && !armed) { try { history.pushState({ cq: 1 }, ''); armed = true; } catch (e) {} }
  if (!!ui.drv !== !!lock) wake(!!ui.drv);
  layerKey = key; hl();
}
addEventListener('popstate', () => { armed = false; if (ui.drv) { ui.drv = null; layer(); } else if (ui.sheet) closeSheet(); else if (ui.tab !== 'today' && me != null) { ui.tab = 'today'; ui.day = null; paint(true); } });
let lock = null; async function wake(on) { if (!on) { const l = lock; lock = null; try { l && l.release && l.release(); } catch (e) {} return; } lock = {}; try { const l = await navigator.wakeLock.request('screen'); if (lock) lock = l; else l.release(); } catch (e) {} }
const buzz = () => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate && navigator.vibrate(8); } catch (e) {} };
const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
function refresh() {
  if (ui.drv?.id) ui.drv = stops().find(x => x.id === ui.drv.id) || null;
  if (ui.sheet?.[0] === 'stop' && !stops().some(x => x.id === ui.sheet[1])) { ui.sheet = null; toast('家人刚删除了这一站'); } if (me == null || ui.step === 'who') return ui.pick == null && !typing() ? layer() : 0; if (ui.form || typing()) return draw(); paint(); }
function paintDot() { document.querySelectorAll('.dot').forEach(e => e.className = 'dot ' + sync.status); const s = $('#stx'); if (s) s.textContent = ST[sync.status]; const p = $('#peers'); if (p) p.textContent = peers(); }
let tt, undo = null; function toast(m, act, lab) { const t = $('#toast'); t.innerHTML = `<span>${esc(m)}</span>` + (act ? `<button data-a="undo">${lab || '撤销'}</button>` : ''); undo = act || null; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 5000 : 2400); }
const openSheet = (k, v, form) => { ui.sheet = [k, v]; ui.form = form || null; ui.err = ''; ui.was = form ? JSON.stringify(form) : ''; layer(); };
/* 两个人同时改同一笔：只送出自己改过的栏位，家人刚改的其他栏位保留 */
function blend(f, cur) { if (!cur || !ui.was) return; const w = JSON.parse(ui.was), eq = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? ''); for (const k of Object.keys(w)) if (k !== 'r' && k !== 'id' && k in cur && eq(k === 'd' ? +f[k] : f[k], w[k])) f[k] = k === 'amt' ? String(cur.amt) : cur[k]; if (cur.r && f.cur === cur.cur) f.r = { ...f.r, [cur.cur]: cur.r }; }
function closeSheet(done) { const f = ui.form, sh = ui.sheet; if (f && done !== 1) { save(f); if (norm(f) !== ui.was) toast('还没有保存', () => { ui.sheet = sh; ui.form = f; ui.err = ''; layer(); }, '继续填'); } ui.sheet = null; ui.form = null; ui.err = ''; paint(); }
const norm = f => JSON.stringify({ ...f, ...(f.d != null && f.t !== undefined ? { d: +f.d } : {}) });
function slideOut(cb) { const m = $('#layer .mask'); if (!m || matchMedia('(prefers-reduced-motion:reduce)').matches) return cb(); m.classList.remove('anim'); m.classList.add('out'); setTimeout(cb, 200); }

/* ---------- 首图动态、视差、吸顶 ---------- */
let raf = 0; function fx() {
  cancelAnimationFrame(raf); const c = $('.hero canvas'); if (!c || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const g = c.getContext('2d'), k = Math.min(2, devicePixelRatio || 1), w = c.width = c.clientWidth * k, h = c.height = c.clientHeight * k, snow = c.dataset.fx === 'snow', P = [...Array(snow ? 46 : 18)].map(() => ({ x: Math.random() * w, y: Math.random() * h, r: (snow ? .8 + Math.random() * 2.200 : 1 + Math.random() * 1.800) * k, v: (.15 + Math.random() * .4) * k, p: Math.random() * 6.300 })); let last = 0;
  const step = t => { raf = requestAnimationFrame(step); if (document.hidden || t - last < 32 || scrollY > h / k || ui.sheet || ui.drv) return; last = t; g.clearRect(0, 0, w, h); for (const q of P) { q.p += .025; if (snow) { q.y += q.v * 2.200; q.x += Math.sin(q.p) * .5 * k; if (q.y > h) q.y = -5; } else { q.y -= q.v * .7; q.x += Math.sin(q.p) * .3 * k; if (q.y < h * .2) q.y = h; } g.globalAlpha = snow ? .75 : Math.max(0, .5 * (.5 + .5 * Math.sin(q.p * 1.700))) * Math.min(1, (q.y / h - .2) * 4); g.fillStyle = snow ? '#fff' : '#FFD592'; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 6.300); g.fill(); } };
  raf = requestAnimationFrame(step);
}
function onScroll() {
  const im = $('#view .hero img'); if (im) im.style.transform = scrollY > 0 && scrollY < 400 ? `translateY(${scrollY * .32}px)` : '';
  const s = $('.stick'); if (s) s.classList.toggle('st', s.getBoundingClientRect().top <= 0 && scrollY > 10);
  if (ui.tab === 'plan') { let c = 1; document.querySelectorAll('[data-day]').forEach(e => { if (e.getBoundingClientRect().top < 190) c = +e.dataset.day; }); if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 10) c = 6; document.querySelectorAll('.day').forEach(b => { const o = +b.dataset.v === c; if (o !== b.classList.contains('on')) { b.classList.toggle('on', o); o ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); } }); }
}
addEventListener('scroll', onScroll, { passive: true });
/* 手势：左右滑换天，下拉关闭弹出页 */
let tch = null; document.addEventListener('touchstart', e => { const t = e.touches[0]; tch = e.touches.length === 1 && !e.target.closest('.hrs') && ui.tab === 'today' && !ui.sheet && !ui.drv && me != null && t.clientX > 24 && t.clientX < innerWidth - 24 ? [t.clientX, t.clientY, Date.now()] : null; }, { passive: true });
document.addEventListener('touchend', e => { if (!tch) return; const t = e.changedTouches[0], x = t.clientX - tch[0], y = t.clientY - tch[1], q = Date.now() - tch[2]; tch = null; if (Math.abs(x) < 64 || Math.abs(x) < Math.abs(y) * 2 || q > 700) return; const d = shown() + (x < 0 ? 1 : -1); if (d < 1 || d > 6) return; goDay(d, x < 0 ? 'slL' : 'slR'); }, { passive: true });
function goDay(d, c) { ui.day = d === now().day ? null : d; const y = scrollY; paint(); const top = $('.paper').offsetTop; scrollTo(0, Math.min(y, top + 60)); if (c) $('.focus')?.classList.add(c); buzz(); }
let drag = null; document.addEventListener('pointerdown', e => { const h = e.target.closest('.grab,.sh,.pic'); if (!h || e.target.closest('button') || !ui.sheet) return; drag = { y: e.clientY, t: Date.now(), s: h.closest('.sheet'), d: 0 }; drag.s.style.animation = 'none'; try { h.setPointerCapture(e.pointerId); } catch (_) {} });
document.addEventListener('pointermove', e => { if (!drag) return; drag.d = Math.max(0, e.clientY - drag.y); drag.s.style.transform = `translateY(${drag.d}px)`; });
const drop = () => { if (!drag) return; const { s, d, t } = drag; drag = null; if (d > 120 || (d > 40 && d / (Date.now() - t) > .5)) { s.style.transition = 'transform .2s ease-in'; s.style.transform = 'translateY(100%)'; setTimeout(closeSheet, 190); } else { s.style.transition = 'transform .25s cubic-bezier(.22,.8,.28,1)'; s.style.transform = ''; } };
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);

/* ---------- 讲解播放 ---------- */
const A = $('#player'); const au = { id: null };
const isOn = id => au.id === id && !A.paused;
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function play(id, at) {
  if (au.id !== id) { au.id = id; A.src = `voice/${id}.mp3`; A.defaultPlaybackRate = A.playbackRate = LS.get('spd', 1); if (at) A.addEventListener('loadedmetadata', () => A.currentTime = at, { once: true }); }
  else if (at != null) A.currentTime = at; else if (!A.paused) return A.pause();
  const g = G(id);
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: g.name, artist: '重庆家庭之旅', artwork: [{ src: `img/${id}.webp`, sizes: '1170x990', type: 'image/webp' }] });
  A.play().catch(e => { if (e.name !== 'AbortError') { toast('讲解还没下载好，连上网络再试一次'); au.id = null; A.removeAttribute('src'); mini(); } });
}
function mini() { const g = G(au.id); document.body.classList.toggle('playing', !!g); $('#mini').innerHTML = g ? `<div><img src="img/t/${g.id}.webp" alt=""><button class="g" data-a="guide" data-v="${g.id}">${g.name}<small class="num" id="mt">${clock(A.currentTime)} / ${clock(g.dur)}</small></button><button class="ib" data-a="play" data-v="${g.id}" aria-label="${A.paused ? '播放' : '暂停'}">${A.paused ? PLAY : PAUSE}</button><button class="ib" data-a="stopau" aria-label="停止讲解">${svg('x')}</button><i class="bar" style="width:${A.currentTime / g.dur * 100}%"></i></div>` : ''; }
function pbtn() { mini(); document.querySelectorAll('#view .pl,#layer .pl').forEach(b => { const o = isOn(b.dataset.v); b.innerHTML = o ? PAUSE : PLAY; b.setAttribute('aria-label', (o ? '暂停' : '播放') + G(b.dataset.v).name); }); }
let hk = -1; function hl() {
  const cur = G(au.id); if (cur) { const m = $('#mt'), b = $('#mini .bar'); if (m) m.textContent = `${clock(A.currentTime)} / ${clock(cur.dur)}`; if (b) b.style.width = Math.min(100, A.currentTime / cur.dur * 100) + '%'; }
  if (!ui.sheet || ui.sheet[0] !== 'guide') return; const g = G(ui.sheet[1]), on = au.id === g.id, t = on ? A.currentTime : 0; let k = -1; if (on && (t > 0 || !A.paused)) g.at.forEach((a, i) => { if (t + .05 >= a) k = i; });
  const sp = document.querySelectorAll('#script span'); $('#script')?.classList.toggle('live', k >= 0); sp.forEach((e, i) => e.classList.toggle('on', i === k));
  if (k !== hk && k > 0 && isOn(g.id) && sp[k]) { const c = $('#layer .sc'), r = sp[k].getBoundingClientRect(), q = c.getBoundingClientRect(); if (r.bottom > q.bottom - 40 || r.top < q.top) c.scrollBy({ top: r.top - q.top - q.height * .35, behavior: 'smooth' }); } hk = k;
  const s = $('#seek'); if (s) { s.value = t; s.style.setProperty('--p', t / g.dur * 100 + '%'); } if ($('#tm')) $('#tm').textContent = clock(t);
}
A.addEventListener('play', pbtn); A.addEventListener('pause', pbtn); A.addEventListener('timeupdate', hl);
A.addEventListener('ended', () => { const g = G(au.id); if (!g) return; if (!heard.includes(g.id)) { heard.push(g.id); LS.set('heard', heard); } const nx = D.guides[D.guides.indexOf(g) + 1]; if (LS.get('cont') && nx && nx.day === g.day) { const at = ui.sheet && ui.sheet[0] === 'guide' && ui.sheet[1] === g.id; play(nx.id); if (at) openSheet('guide', nx.id); } else { A.currentTime = 0; pbtn(); hl(); } if (ui.tab === 'guide' && !typing()) draw(); });

/* ---------- 操作 ---------- */
async function copy(t, m = '已复制') { try { await navigator.clipboard.writeText(t); toast(m); } catch (e) { const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; document.body.append(x); x.select(); const ok = document.execCommand('copy'); x.remove(); toast(ok ? m : '复制失败，请长按文字复制'); } }
const blankX = () => ({ cur: LS.get('cur', 'CNY'), amt: '', c: '餐饮', n: '', by: me ?? 0, who: [0, 1, 2, 3, 4, 5], r: { TWD: rate.TWD, MYR: rate.MYR, CNY: 1 } });
const save = f => { const el = $('#layer form'); if (el && f) for (const e of el.elements) if (e.name) f[e.name] = e.value; };
const ACT = {
  tab(v) { $('#toast').classList.remove('on'); const same = ui.tab === v; ui.tab = v; ui.edit = 0; if (v === 'today') ui.day = null; if (same) { paint(); return scrollTo({ top: 0, behavior: 'smooth' }); } paint(true); if (v === 'plan') { const n = now().day; if (n > 1 && n < 7) scrollTo(0, $('#pd' + n).offsetTop - 96); } },
  day(v) { const a = shown(); goDay(+v, +v > a ? 'slL' : +v < a ? 'slR' : ''); }, jump(v) { ui.open[v] = true; draw(); scrollTo({ top: $('#pd' + v).offsetTop - ($('.stick').offsetHeight || 80) + 8, behavior: 'smooth' }); }, fold(v) { ui.open[v] = !isOpen(+v); draw(); },
  todo() { ui.list = 'book'; ACT.tab('list'); }, scope(v) { ui.scope = v; paint(); }, edit() { ui.edit = !ui.edit; paint(); }, showdone() { ui.showDone = !ui.showDone; paint(); },
  stop(v) { openSheet('stop', v); }, guide(v) { openSheet('guide', v); $('#layer .sc').scrollTop = 0; },
  drv(v) { const s = stops().find(x => x.id === v); if (!s.place) return toast('这一站还没填地点'), openSheet('stop', v); ui.drv = s; layer(); },
  home(v) { ui.drv = D[v]; layer(); }, closedrv() { ui.drv = null; layer(); },
  map(v) { const c = /彭水/.test(v) ? '彭水' : '重庆'; window.open(`https://uri.amap.com/search?keyword=${encodeURIComponent(v.split('，')[0].replace(/（.*?）/g, ''))}&city=${encodeURIComponent(c)}&src=chongqing-trip&callnative=1`, '_blank', 'noopener'); },
  copy(v) { copy(v); }, async invite() { const t = `重庆家庭之旅\n点开网址，选自己是哪一位就能用：\n${framed ? HOME : location.origin + location.pathname}?openExternalBrowser=1\n只给自家人用，请不要转给别人。`; try { if (navigator.share) return await navigator.share({ text: t }); } catch (e) { if (e.name === 'AbortError') return; } copy(t, '网址已复制，贴给家人就好'); },
  install() { openSheet('install'); }, noinst() { LS.set('noinst', 1); closeSheet(1); }, async doinst() { const p = ask; ask = null; closeSheet(1); try { await p.prompt(); } catch (e) {} },
  newstop(v) { openSheet('editstop', 0, { d: +v, n: '', t: '', e: '', how: '', note: '', place: '', addr: '' }); },
  editstop(v) { openSheet('editstop', v, { ...stops().find(x => x.id === v) }); },
  delstop() { const id = ui.form.id, old = M['s:' + id]?.[0]; put('s:' + id, { ...(old || {}), del: 1 }); closeSheet(1); toast('已删除', () => put('s:' + id, { ...(old || {}), del: 0 })); },
  newx() { openSheet('x', 0, blankX()); $('#layer [name=amt]')?.focus({ preventScroll: true }); },
  editx(v) { const x = expenses().find(q => q.id === v); if (!x) return; if (x.k === 't') { put('x:' + v, { ...M['x:' + v][0], del: 1 }); paint(); return toast('已取消这笔还款', () => put('x:' + v, { ...M['x:' + v][0], del: 0 })); } openSheet('x', v, { ...x, amt: String(x.amt), n: x.n || '', who: [...x.who], r: { TWD: rate.TWD, MYR: rate.MYR, CNY: 1, [x.cur]: x.r } }); },
  delx() { const id = ui.form.id, o = M['x:' + id][0]; put('x:' + id, { ...o, del: 1 }); closeSheet(1); toast('已删除', () => put('x:' + id, { ...o, del: 0 })); },
  xcur(v) { save(ui.form); ui.form.cur = v; layer(); }, xcat(v) { save(ui.form); ui.form.c = v; layer(); }, xby(v) { save(ui.form); ui.form.by = +v; layer(); },
  xwho(v) { save(ui.form); const w = ui.form.who, i = w.indexOf(+v); i < 0 ? w.push(+v) : w.splice(i, 1); w.sort(); layer(); }, xall() { save(ui.form); ui.form.who = ui.form.who.length === 6 ? [] : [0, 1, 2, 3, 4, 5]; layer(); },
  settle() { openSheet('settle'); },
  paid(v) { const o = balance().out[+v]; if (!o) return; const id = uid(); put('x:' + id, { k: 't', amt: o.f / 100, cur: 'CNY', r: 1, by: o.from, who: [o.to], d: now().day, at: Date.now() }); layer(); draw(); buzz(); toast('已记录还款', () => put('x:' + id, { ...M['x:' + id][0], del: 1 })); },
  lst(v) { ui.list = v; ui.edit = 0; paint(); }, tick(v, e) { put(e.dataset.k, +v); buzz(); const k = e.dataset.k; e.closest('.row').classList.toggle('done', +v === 1); setTimeout(() => { if (ui.tab === 'list') paint(); }, 260); if (+v) toast('已完成', () => put(k, 0)); }, newitem() { openSheet('item'); $('#layer input')?.focus(); },
  delitem(v) { const own = M['i:' + v]; own ? put('i:' + v, { ...own[0], del: 1 }) : put('h:' + v, 1); paint(); toast('已删除', () => own ? put('i:' + v, { ...own[0], del: 0 }) : put('h:' + v, 0)); },
  play(v) { play(v); }, stopau() { A.pause(); au.id = null; A.removeAttribute('src'); pbtn(); hl(); }, sent(v) { play(ui.sheet[1], G(ui.sheet[1]).at[+v]); },
  skip(v) { const id = ui.sheet[1]; if (au.id !== id) return play(id); A.currentTime = Math.max(0, Math.min(G(id).dur - .5, A.currentTime + +v)); hl(); }, speed() { const s = SPD[(SPD.indexOf(LS.get('spd', 1)) + 1) % 3]; LS.set('spd', s); A.playbackRate = A.defaultPlaybackRate = s; layer(); }, cont() { LS.set('cont', LS.get('cont') ? 0 : 1); layer(); },
  settings() { openSheet('settings'); }, update, resync() { sync.pause(); sync.connect(); }, size(v) { LS.set('big', +v); look(); paint(); }, theme(v) { LS.set('theme', v); look(); paint(); },
  who() { ui.sheet = null; ui.step = 'who'; ui.pick = me; layer(); }, pick(v) { ui.pick = +v; layer(); buzz(); },
  wx(v) { openSheet('wx', +v); forecast(); }, wday(v) { ui.sheet = ['wx', +v]; layer(); const s = $('.sc'); if (s) s.scrollTop = 0; },
  close() { slideOut(closeSheet); }, mask(v, e, t) { if (t === e) slideOut(closeSheet); },
  undo() { if (undo) { const u = undo; undo = null; $('#toast').classList.remove('on'); const s = ui.sheet; u(); if (ui.sheet === s) paint(); } },
  async export() { const n = `重庆之旅备份-${pname(me ?? 0).replace(/[^\p{L}\p{N}]/gu, '') || '家人'}.json`, f = new File([JSON.stringify({ app: 'cq27', m: M })], n, { type: 'application/json' }); try { if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  import() { $('#file').click(); }
};
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t || !ACT[t.dataset.a]) return; if (!ui.sheet && !ui.drv && t.dataset.v && !t.closest('#layer')) backTo = `[data-a="${t.dataset.a}"][data-v="${CSS.escape(t.dataset.v)}"]`; ACT[t.dataset.a](t.dataset.v, t, e.target); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (ui.drv) ACT.closedrv(); else if (ui.sheet) closeSheet(); });
document.addEventListener('input', e => {
  const t = e.target; if (ui.form && ui.sheet?.[0] === 'x') { save(ui.form); const h = $('#xh'); if (h) h.textContent = xhint(); if (t.name === 'amt') t.style.setProperty('--n', Math.max(1, t.value.length)); }
  if (t.id === 'seek') { const id = ui.sheet[1]; if (au.id === id) { A.currentTime = +t.value; hl(); } else play(id, +t.value); }
});
document.addEventListener('change', async e => {
  const t = e.target; if (t.dataset.c === 'name') { const v = t.value.trim(), i = +t.dataset.v; if (v && v !== pname(i)) { put('p:' + i, v); toast('已改名'); draw(); } else t.value = pname(i); }
  if (t.id === 'file' && t.files[0]) { try { const j = JSON.parse(await t.files[0].text()); if (j.app !== 'cq27') throw 0; const n = merge(j.m); if (n) sync.changed(); toast(n ? '已合并家人的资料' : '资料已经是最新的'); paint(); } catch (_) { toast('这个文件不是本应用的备份'); } t.value = ''; }
});
document.addEventListener('submit', e => {
  e.preventDefault(); const k = e.target.dataset.f, v = Object.fromEntries(new FormData(e.target)), bad = m => { if (ui.form) save(ui.form); const keep = v; ui.err = m; layer(); if (!ui.form) for (const n in keep) { const x = $(`#layer [name="${n}"]`); if (x) x.value = keep[n]; } $('#layer .err')?.scrollIntoView({ block: 'nearest' }); };
  if (k === 'me') { const n = v.n.trim(); me = ui.pick; LS.set('me', me); ui.step = null; keepUrl(); if (n && n !== e.target.n.defaultValue && n !== pname(me)) put('p:' + me, n); paint(true); media(); }
  if (k === 'item') { const n = v.n.trim(); if (!n) return bad('请填写内容'); put('i:' + uid(), { l: ui.list, n, at: Date.now() }); closeSheet(1); }
  if (k === 'stop') { const f = ui.form; save(f); if (f.id) blend(f, stops().find(x => x.id === f.id)); const n = f.n.trim(); if (!n) return bad('请填写名称'); if (!f.t) return bad('请选择开始时间'); if (f.e && f.e <= f.t) return bad('结束时间要比开始时间晚'); const o = base[f.id]; const l = f.how.trim() === (o?.how || '') && o ? o.l : f.how.trim().split(/[，。,\n]/)[0].slice(0, 8); put('s:' + (f.id || 'n' + uid()), { d: +f.d, n, t: f.t, e: f.e, l, how: f.how.trim(), note: f.note.trim(), place: f.place.trim(), addr: f.addr.trim(), g: f.g || '' }); closeSheet(1); toast('已保存，全家会看到'); }
  if (k === 'x') { const f = ui.form; save(f); if (f.id) blend(f, expenses().find(x => x.id === f.id)); const a = Math.round(num(f.amt) * 100) / 100; if (!(a > 0)) return bad('请输入金额'); if (a > 1e7) return bad('金额太大，请检查一下'); if (!f.who.length) return bad('请至少选一个人分摊'); LS.set('cur', f.cur); put('x:' + (f.id || uid()), { amt: a, cur: f.cur, r: f.r[f.cur], c: f.c, n: f.n.trim(), by: f.by, who: f.who, d: f.d ?? now().day, at: f.at || Date.now() }); closeSheet(1); buzz(); toast('已记好'); }
});
const mqd = matchMedia('(prefers-color-scheme: dark)');
function look() { const r = document.documentElement, t = theme(), dk = t === 'dark' || (t === 'auto' && mqd.matches); r.classList.toggle('big', !!LS.get('big')); r.classList.toggle('dark', dk); document.querySelector('meta[name=theme-color]').content = dk ? '#0C1222' : '#F3F4F7'; }
mqd.addEventListener('change', look);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });

/* ---------- 网络资料：汇率、天气、讲解离线 ---------- */
async function rates() { if (Date.now() - rate.at < 6 * 36e5) return; try { const r = await (await fetch('https://open.er-api.com/v6/latest/CNY')).json(); const { TWD, MYR } = r.rates; if (TWD > 3 && TWD < 7 && MYR > .4 && MYR < .9) { rate = { TWD: +TWD.toFixed(4), MYR: +MYR.toFixed(4), at: Date.now() }; LS.set('rate', rate); refresh(); } } catch (e) {} }
let wxt = 0, wxBusy = false;
async function forecast(again = 0) {
  if (wxBusy || Date.now() - (wx.at || 0) < 36e5) return; wxBusy = true; const r = await W.load(wx).catch(() => null); wxBusy = false;
  if (r) { wx = r; LS.set('wx2', wx); refresh(); } if ((!r || r.part) && again < 4) { clearTimeout(wxt); wxt = setTimeout(() => forecast(again + 1), 20000 * (again + 1)); }
}
setInterval(() => { if (!document.hidden) forecast(); }, 6e5);
let got = LS.get("got2", 0); const offline = () => got >= D.guides.length ? '已经可以离线使用' : `讲解下载中 ${got}/${D.guides.length}`;
async function media() { if (!('caches' in window) || !navigator.serviceWorker?.controller) return; let n = 0; for (const u of [...D.guides.map(g => `voice/${g.id}.mp3`)]) { try { const c = await caches.open('cq27-voice2'), h = new URL(u, location.href).href; if (!await c.match(h)) { const r = await fetch(h); if (!r.ok) continue; if (!await c.match(h)) await c.put(h, r); } if (u.startsWith("voice")) n++; } catch (e) { break; } got = n; const s = $('#off'); if (s) s.textContent = offline(); } LS.set("got2", n); }
const online = () => { rates(); forecast(); sync.key ? sync.connect() : sync.start(code); if (me != null) media(); };
addEventListener('online', () => { sync.pause(); online(); });
let tick = Date.now(), hid = 0; /* 手机在后台会悄悄断线，回来时一律重新连，马上拿到最新资料 */
document.addEventListener('visibilitychange', () => { if (document.hidden) { hid = Date.now(); setTimeout(() => { if (document.hidden) sync.pause(); }, 4000); if (fresh) upgrade(); } else { tick = Date.now(); if (Date.now() - hid > 3000) sync.pause(); online(); refresh(); renew(); } });
/* 应用有新版时自动换上；正在填写、看详情或听讲解时先不打断 */
let reg = null, fresh = false; const renew = () => { reg && reg.update().catch(() => {}); };
const upgrade = () => { if (ui.form || ui.sheet || ui.drv || typing() || !A.paused || me == null || ui.step === 'who') return; swap(); };
/* 一键更新：先留一份资料备份，再换程序。资料和程序分开存放，更新不会动到 */
const swap = () => { fresh = false; persist(); LS.set('m.bak', M); try { sessionStorage.setItem('cq27.tab', ui.tab); } catch (e) {} location.reload(); };
let upBusy = false;
async function update() {
  if (upBusy) return; if (fresh) return swap(); if (!navigator.onLine) return toast('现在没有网络，连上后再更新'); upBusy = true; toast('正在找新版…');
  try {
    if (!reg) return swap(); await reg.update(); const end = Date.now() + 30000;
    if (!fresh && !reg.installing && !reg.waiting) return toast(`已经是最新版（版本 ${VER}）`);
    toast('正在下载新版，请稍等…'); while (!fresh && Date.now() < end) await new Promise(r => setTimeout(r, 200));
    fresh ? swap() : toast('网络有点慢，下载好会自动更新');
  } catch (e) { toast('没有连上，请等一下再试'); } finally { upBusy = false; }
}
setInterval(() => { if (fresh) upgrade(); }, 3000); setInterval(() => { if (!document.hidden) renew(); }, 120000);
const wake2 = () => { if (document.hidden || sync.status === 'ok' && Date.now() - tick < 9000) return; tick = Date.now(); sync.pause(); online(); refresh(); };
setInterval(() => { if (Date.now() - tick > 9000) wake2(); tick = Date.now(); }, 2000); addEventListener('pageshow', e => { if (e.persisted) { tick = 0; wake2(); } });
let lastMin = ''; setInterval(() => { const n = now(); if (n.hm !== lastMin) { lastMin = n.hm; if (!document.hidden && ui.tab === 'today' && !ui.sheet && !ui.drv && me != null) paint(); } }, 5000);
if ('serviceWorker' in navigator) { if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = true; }); navigator.serviceWorker.register('sw.js').then(x => { reg = x; return navigator.serviceWorker.ready; }).then(() => { if (navigator.serviceWorker.controller) media(); else navigator.serviceWorker.addEventListener('controllerchange', () => me != null && media(), { once: true }); }).catch(() => {}); }
navigator.storage?.persist?.().catch(() => {});
try { const t = sessionStorage.getItem('cq27.tab'); sessionStorage.removeItem('cq27.tab'); if (V[t]) ui.tab = t; } catch (e) {}
{ const v = LS.get('ver', 0); if (v !== VER) { LS.set('ver', VER); if (me != null) setTimeout(() => toast(`已更新到版本 ${VER}，资料都在`), 900); } }
adopt(); look(); paint(); online();
window.__cq = { balance, shares, put, merge, sync, get M() { return M; }, expenses, stops, now, focus };
})();
