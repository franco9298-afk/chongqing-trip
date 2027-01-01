/* 天气与穿搭：抓逐时预报（两个来源互相备援）、跟着行程换地点、算出穿什么带什么 */
(() => {
const Z = { cq: ['重庆市区', 29.56, 106.57, 250], ps: ['彭水', 29.29, 108.17, 250], wl: ['武隆', 29.43, 107.8, 1100], xn: ['仙女山', 29.47, 107.77, 1850] };
const AT = { 'd3-2': 'ps', 'd3-3': 'ps', 'd3-4': 'ps', 'd3-5': 'ps', 'd3-6': 'ps', 'd4-1': 'ps', 'd4-2': 'wl', 'd4-3': 'xn', 'd4-4': 'xn' }, NIGHT = { 4: 'ps' };
const NAME = ['晴', '多云', '阴', '有雾', '小雨', '下雨', '下雪', '雨夹雪', '雷雨'];
const wmo = c => c === 0 ? 0 : c < 3 ? 1 : c === 3 ? 2 : c < 50 ? 3 : [56, 57, 66, 67].includes(c) ? 7 : [51, 53, 55, 61, 80].includes(c) ? 4 : c < 66 || c === 81 || c === 82 ? 5 : c < 90 ? 6 : 8;
const sym = s => /thunder/.test(s) ? 8 : /sleet/.test(s) ? 7 : /snow/.test(s) ? 6 : /lightrain/.test(s) ? 4 : /rain/.test(s) ? 5 : /fog/.test(s) ? 3 : /^cloudy/.test(s) ? 2 : /clearsky/.test(s) ? 0 : 1;
const r1 = x => Math.round(x * 10) / 10, T0 = Date.UTC(2026, 11, 31, 16);          /* 重庆时间 1月1日0点 */
const feel = (t, rh, w) => t + .33 * rh / 100 * 6.105 * Math.exp(17.27 * t / (237.7 + t)) - .7 * w - 4;
async function grab(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw r.status; return await r.json(); } finally { clearTimeout(t); } }
/* 每格：[温度, 体感, 雨量, 天气, 几小时一格] */
async function om() {
  const q = i => Object.values(Z).map(z => z[i]).join(','), j = await grab(`https://api.open-meteo.com/v1/forecast?latitude=${q(1)}&longitude=${q(2)}&elevation=${q(3)}&hourly=temperature_2m,apparent_temperature,precipitation,weather_code&wind_speed_unit=ms&timezone=Asia%2FShanghai&start_date=2027-01-01&end_date=2027-01-07`), o = {};
  Object.keys(Z).forEach((k, n) => { const h = j[n].hourly; o[k] = {}; h.time.forEach((t, i) => { const x = Math.round((Date.parse(t + ':00+08:00') - T0) / 36e5); if (x >= 0 && x <= 144 && h.temperature_2m[i] != null) o[k][x] = [r1(h.temperature_2m[i]), r1(h.apparent_temperature[i] ?? h.temperature_2m[i]), r1(h.precipitation[i] || 0), wmo(h.weather_code[i] ?? 3), 1]; }); if (!Object.keys(o[k]).length) throw 0; });
  return o;
}
async function met() {
  const o = {};
  await Promise.all(Object.entries(Z).map(async ([k, [, la, lo, al]]) => { try { const j = await grab(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${la}&lon=${lo}&altitude=${al}`), m = {};
    for (const s of j.properties.timeseries) { const x = Math.round((Date.parse(s.time) - T0) / 36e5), d = s.data.instant.details, n = s.data.next_1_hours || s.data.next_6_hours; if (x < 0 || x > 144 || !n) continue; m[x] = [r1(d.air_temperature), r1(feel(d.air_temperature, d.relative_humidity, d.wind_speed)), r1(n.details.precipitation_amount || 0), sym(n.summary.symbol_code), s.data.next_1_hours ? 1 : 6]; }
    if (Object.keys(m).length) o[k] = m; } catch (e) {} }));
  if (!Object.keys(o).length) throw 0; return o;
}
/* 已经过去的时间保留旧资料，之后的全部换新 */
function blend(old, nu) { const z = { ...old }; for (const k in nu) { const first = Math.min(...Object.keys(nu[k]).map(Number)), keep = Object.fromEntries(Object.entries(old[k] || {}).filter(([x]) => +x < first)); z[k] = { ...keep, ...nu[k] }; } return z; }
async function load(w) {
  const old = w && w.z || {};
  try { return { z: blend(old, await om()), at: Date.now(), src: 'om' }; } catch (e) {}
  if (w && w.src === 'om' && Date.now() - w.at < 6 * 36e5) return null;
  try { const n = await met(), all = Object.keys(n).length === 4; return { z: blend(old, n), at: all ? Date.now() : w && w.at || 0, src: 'met', part: !all }; } catch (e) { return null; }
}
const mins = t => { const [h, m] = (t || '0:0').split(':'); return h * 60 + +m; };
/* 早上6点到晚上12点，每个小时人在哪里就用哪里的预报 */
function cells(w, d, L) {
  const out = [];
  for (let h = 6; h <= 24; h++) {
    const m = h * 60 + 30; let z = NIGHT[d] || 'cq', st = null;
    for (const s of L) { if (mins(s.t) > m) break; z = s.id in AT ? AT[s.id] : /^n/.test(s.id) ? z : 'cq'; st = m < mins(s.e || s.t) ? s : null; }
    const c = w && w.z && w.z[z] && w.z[z][(d - 1) * 24 + h]; if (c) out.push({ h, z, s: h < 24 ? st : null, t: c[0], f: c[1], r: c[2], k: c[3], n: c[4] });
  }
  return out;
}
const wet = c => c.r > 0 && c.k > 3 || c.k > 3;
function main(C) { if (!C.length) return 2; const W = C.filter(wet); if (W.reduce((a, c) => a + c.n, 0) >= 2) return Math.max(...W.map(c => c.k)); const n = {}; C.forEach(c => { if (c.k < 4) n[c.k] = (n[c.k] || 0) + c.n; }); return +(Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [2])[0]; }
const span = C => { const a = Math.round(Math.min(...C.map(c => c.t))), b = Math.round(Math.max(...C.map(c => c.t))); return a === b ? `${a}℃` : `${a}到${b}℃`; };
const brief = C => `${NAME[main(C)]}，${span(C)}`;
function parts(C) { return [['早上', 6, 11], ['下午', 12, 17], ['晚上', 18, 24]].map(([n, a, b]) => { const P = C.filter(c => c.h >= a && c.h <= b); return P.length ? { n, k: main(P), night: a > 17, text: NAME[main(P)], t: span(P), z: [...new Set(P.map(c => Z[c.z][0]))].join('、') } : null; }).filter(Boolean); }
function rainy(C) { const R = []; for (const c of C.filter(wet)) { const e = c.h + c.n, l = R[R.length - 1]; if (l && l[1] >= c.h) l[1] = e; else R.push([c.h, e]); } return R.map(([a, b]) => `${a}点到${Math.min(b, 24)}点`).slice(0, 2).join('、'); }
function outfit(C, L) {
  const D = C.filter(c => c.h >= 7 && c.h <= 22), X = D.length ? D : C, mn = Math.round(Math.min(...X.map(c => c.f))), mx = Math.round(Math.max(...X.map(c => c.f))), hi = Math.round(Math.max(...X.map(c => c.t))), hill = X.some(c => c.z === 'xn'), W = X.filter(wet), snow = X.some(c => c.k === 6 || c.k === 7), has = id => L.some(s => s.id === id);
  const v = mn <= 1 || hill && mn <= 4 ? 0 : mn <= 7 ? 1 : mn <= 13 ? 2 : 3, warm = mx - mn >= 8 && hill ? '下山后可以脱' : mx - mn >= 6 && hi >= 13 ? `中午${hi}℃，热了就脱` : '';
  const P = [
    ['羽绒服加厚毛衣，帽子手套都戴上', ['puffer', '长羽绒服', '盖过屁股最暖'], ['sweater', '厚毛衣', warm || '抓绒衣也可以'], ['base', '保暖内衣', '贴身穿一件'], ['pants', '加绒长裤', '裤脚塞进鞋里'], ['boot', '防滑靴', '鞋底纹路要深'], ['hat', '帽子手套', '再加一条围巾']],
    ['羽绒服加毛衣，围巾带着', ['puffer', '羽绒服', '厚大衣也可以'], ['sweater', '毛衣', warm || '进室内刚刚好'], ['base', '保暖内衣', '怕冷的人穿'], ['pants', '厚长裤', '不要露脚踝'], ['shoe', '防滑运动鞋', '今天走路多'], ['scarf', '围巾', '脖子最怕风']],
    ['厚外套加薄毛衣，早晚加围巾', ['coat', '厚外套', '挡风的最好'], ['sweater', '薄毛衣', warm || '里面穿长袖'], ['base', '长袖上衣', '贴身吸汗'], ['pants', '长裤', '一般厚度就好'], ['shoe', '运动鞋', '选最好走的'], ['scarf', '薄围巾', '早晚用得到']],
    ['薄外套加长袖就够', ['coat', '薄外套', '早晚穿上'], ['base', '长袖上衣', warm || '一件就够'], ['pants', '长裤', '透气一点的'], ['shoe', '运动鞋', '选最好走的']]
  ][v].map(x => typeof x === 'string' ? x : { i: x[0], n: x[1], w: x[2] });
  const bring = [], care = [], when = rainy(X);
  if (W.length) bring.push({ i: 'brolly', n: '雨伞', w: snow ? `${when}有雨雪` : `${when}有雨` });
  if (mn <= 5) bring.push({ i: 'heat', n: '暖宝宝', w: hill ? '每人两片，贴衣服外层' : '贴在衣服外层，别贴皮肤' });
  if (hill) bring.push({ i: 'grip', n: '防滑鞋套', w: '山上有雪或结冰时用' });
  if (mn <= 10) bring.push({ i: 'flask', n: '保温杯', w: '装热水，随时喝一口' });
  if (hill) care.push('仙女山海拔约1900米，雪地和栈道会滑。走慢一点，觉得喘就先休息。');
  if (X.some(c => c.k === 3 && c.h <= 11)) care.push('早上有雾，车会开得慢，江边也看不远，出门多留一点时间。');
  if (W.length) care.push(snow ? '下雪后台阶可能结冰，扶着扶手走，别赶时间。' : '石板路和台阶淋了雨很滑，走有扶手的那一边。');
  const E = X.filter(c => c.h >= 18), em = E.length ? Math.round(Math.min(...E.map(c => c.f))) : 99;
  if (has('d2-6') && X[0] && L[0].d === 2 || has('d5-5') && L[0].d === 5) care.push(em < 99 ? `晚上在江边，体感约${em}℃，先围好围巾再出门。` : '晚上在江边比较凉，先围好围巾再出门。');
  else if (em < mx - 3) care.push(`天黑后体感会降到${em}℃，晚饭前先把外套穿上。`);
  if (care.length < 2) care.push('室内外温差大，进餐厅先脱外套，出来再穿上。');
  return { v, head: P[0], wear: P.slice(1), bring, care: care.slice(0, 3), mn, mx };
}
/* ---------- 天气图标 ---------- */
const CL = (c, y = 0) => `<path d="M9 ${24 + y}a5.500 5.500 0 0 1-.6-10.960A7.500 7.500 0 0 1 22.900 11.900A6.100 6.100 0 0 1 23 24z" fill="${c}"/>`, drop = (x, y, l = 4) => `<path d="M${x} ${y}l-1.200 ${l}" stroke="#4A93D9" stroke-width="2" stroke-linecap="round"/>`, flake = (x, y) => `<circle cx="${x}" cy="${y}" r="1.500" fill="#7FB4E6"/>`;
const SUN = '<circle cx="16" cy="16" r="6.200" fill="#F2AE3D"/><g stroke="#F2AE3D" stroke-width="2.200" stroke-linecap="round">' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M16 6.500V4" transform="rotate(${a} 16 16)"/>`).join('') + '</g>', MOON = '<path d="M21.500 19.800A9 9 0 0 1 13 7.300a9.200 9.200 0 1 0 8.500 12.500z" fill="#E9B95C" transform="translate(1 0)"/>';
function icon(k, night) {
  const a = '#9FB0C9', b = '#7D8FAC', small = g => `<g transform="translate(9 -3) scale(.72)">${g}</g>`;
  const g = [night ? MOON : SUN, small(night ? MOON : SUN) + CL(a, 2), `<g transform="translate(5 -4) scale(.8)">${CL(b)}</g>` + CL(a, 2), CL(a, -4) + `<g stroke="${b}" stroke-width="2.200" stroke-linecap="round"><path d="M7 23.500h18M10 27.500h12"/></g>`, CL(a, -3) + drop(12.500, 24) + drop(19.500, 24), CL(b, -3) + drop(10.500, 23.500, 5) + drop(16, 24.500, 5) + drop(21.500, 23.500, 5), CL(a, -3) + flake(10.500, 25) + flake(16, 27.500) + flake(21.500, 25), CL(a, -3) + drop(11, 24) + flake(16.500, 27) + drop(22, 24), CL(b, -3) + '<path d="M17 20l-4 5.500h3l-1 4.500l4.500-6h-3z" fill="#F2AE3D"/>'][k];
  return `<svg class="wi" viewBox="0 0 32 32" role="img" aria-label="${NAME[k]}">${g}</svg>`;
}
/* ---------- 衣物小图 ---------- */
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`, S = (d, c, w = 1.6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, two = g => g + `<g transform="matrix(-1 0 0 1 64 0)">${g}</g>`;
const top = (c, d) => two(P('M21 14Q13 16 11 25L6.500 45Q6 48.500 9 49.200L12.500 50Q15.500 50.500 16.300 47.500L21 30Z', d)) + P('M21 14Q32 20 43 14L47 19V50Q47 55 42 55H22Q17 55 17 50V19Z', c);
const ART = {
  puffer: P('M21 15Q20 5 32 5T43 15L39 22H25Z', '#A63A2A') + P('M26 15Q26 9.500 32 9.500T38 15L36 20H28Z', '#6F2219') + top('#D2513C', '#B54130') + two(S('M9.500 33l8 2M8 40.500l7.500 1.800', '#8F2F22')) + S('M17 28Q24.500 31 32 28T47 28M17 37Q24.500 40 32 37T47 37M17 46Q24.500 49 32 46T47 46', '#A63A2A') + S('M32 20V55', '#F3D9A8', 2),
  coat: top('#4C6CA6', '#3E5A8E') + P('M24 15L32 30L40 15L43 14L45 18L34 35V55H30V35L19 18L21 14Z', '#34507F') + P('M26 15.800L32 27L38 15.800Q32 18.500 26 15.800Z', '#F1E4CE') + `<g fill="#E3B266"><circle cx="35.500" cy="38" r="1.500"/><circle cx="35.500" cy="46" r="1.500"/></g>` + two(S('M21.500 43.500h6', '#2C4570', 2)),
  sweater: top('#E0B068', '#CC9A50') + P('M23.500 13.200Q32 22 40.500 13.200L42.500 16Q32 26 21.500 16Z', '#B98538') + S('M18 31l3.500 3.500l3.500-3.500l3.500 3.500l3.500-3.500l3.500 3.500l3.500-3.500l3.500 3.500l3.500-3.500', '#FFF3DC', 2) + S('M18 38l3.500 3.500l3.500-3.500l3.500 3.500l3.500-3.500l3.500 3.500l3.500-3.500l3.500 3.500l3.500-3.500', '#A8452F', 2) + P('M17 49H47V50Q47 55 42 55H22Q17 55 17 50Z', '#B98538') + two(P('M7.300 42.500L15.700 44.500L14.800 48.500Q14 50.500 12 50L8.500 49Q6 48 6.500 45.500Z', '#B98538')),
  base: top('#B9C7DE', '#A3B4D0') + P('M24 14.800Q32 23 40 14.800L42.300 14.300Q32 27 21.700 14.300Z', '#8194B8') + two(S('M22.500 24v26', '#A3B4D0', 1.300)) + S('M28 50h8', '#8194B8', 1.500),
  pants: P('M20 8H44L49 54Q49 57 46 57H38.500Q36 57 35.700 54.500L32 27L28.300 54.500Q28 57 25.500 57H18Q15 57 15 54Z', '#46557A') + P('M20 8H44L44.700 14H19.300Z', '#333F5E') + S('M32 14v9M22 19q4 1 4.500-5M42 19q-4 1-4.500-5', '#2A3550') + P('M30 9.500h4v3h-4z', '#E3B266') + two(S('M21.500 28L20.500 52', '#56668E', 1.300)),
  shoe: P('M6 43V27Q6 24 9 24.500Q14 26.500 19 23Q21 21.500 23 23.500L37 35Q40 37 45 37.500Q57 39 58 46Z', '#EDEFF5') + P('M6 43V27Q6 24 9 24.500Q12 26 15.500 25L20 43Z', '#3E5C93') + S('M25 26l-4 4M29.500 29.500l-4 4M34 33l-4 4', '#A63A2A', 2) + P('M5 42.500H58.500Q60 48.500 55 48.500H9Q5 48.500 5 44.500Z', '#C2503D') + P('M6 47H57V49.500Q57 50.500 56 50.500H8Q6 50.500 6 49Z', '#46557A'),
  boot: P('M15 9H35V32Q36 36 42 37.500Q56 40 57 49H15Z', '#9A6540') + P('M13.500 7.500Q13.500 5.500 15.500 5.500H35Q37 5.500 37 7.500V13H13.500Z', '#F1E4CE') + S('M27 20h8M27 26h8M28 32l8-.5', '#F3D9A8', 2) + P('M15 49Q28 45 42 37.500Q56 40 57 49Z', '#7F4F30') + P('M13 48H58V54H52V57H46V54H41V57H35V54H30V57H24V54H19V57H13Z', '#39302C'),
  scarf: P('M17 17Q32 7 47 17Q52 24 46 30Q32 38 18 30Q12 24 17 17Z', '#C2503D') + P('M23 19.500Q32 14 41 19.500Q43 22.500 40 24.500Q32 28.500 24 24.500Q21 22.500 23 19.500Z', '#7E271B') + P('M34 31L46 28L50 53L39 55Z', '#D2513C') + P('M35.500 39.500L47.700 37.500L48.400 41.500L36.400 43.500ZM37.200 47.500L49.100 45.500L49.600 48.700L37.800 50.700Z', '#F3D9A8') + S('M40 55v3.500M43.500 54.500v3.500M47 54v3.500', '#D2513C', 1.800),
  hat: '<circle cx="24" cy="8" r="4.500" fill="#F1E4CE"/>' + P('M8 28Q8 11 24 11T40 28Z', '#3F7F76') + S('M15 27Q15 16 21 12M24 27V12M33 27Q33 16 27 12', '#2C6F66') + P('M6 27.500Q6 25 8.500 25H39.500Q42 25 42 27.500V32Q42 34.500 39.500 34.500H8.500Q6 34.500 6 32Z', '#E0B068') + P('M30 56V43Q30 37 36 37H45Q50 37 50 42.500L54 39Q57 37 58.500 39.500Q59.500 41.500 57.500 44L50 52V56Z', '#C2503D') + P('M28.500 52H51.500V58Q51.500 59.500 50 59.500H30Q28.500 59.500 28.500 58Z', '#F1E4CE'),
  brolly: S('M32 30V52Q32 57 37 57T42 52', '#8A5A3B', 3) + P('M5 33Q7 9 32 8T59 33Q54.500 28.500 50 33Q45.500 28.500 41 33Q36.500 28.500 32 33Q27.500 28.500 23 33Q18.500 28.500 14 33Q9.500 28.500 5 33Z', '#3E5C93') + P('M32 8Q21 15 23 33Q27.500 28.500 32 33Q36.500 28.500 41 33Q43 15 32 8Z', '#5B7BB8') + S('M32 4.500v4', '#8A5A3B', 2.600),
  heat: '<rect x="13" y="12" width="38" height="44" rx="6" fill="#C2503D"/><rect x="18" y="19" width="28" height="30" rx="4" fill="#FFF1DC"/>' + S('M25 43q-4-4 0-8t0-8M32 43q-4-4 0-8t0-8M39 43q-4-4 0-8t0-8', '#E07A3C', 2.600) + S('M19 15.500h26', '#F3A98F', 1.600),
  flask: '<rect x="20" y="20" width="24" height="38" rx="6" fill="#3F7F76"/><rect x="23" y="7" width="18" height="11" rx="3.500" fill="#46557A"/><rect x="21" y="17" width="22" height="5" rx="2" fill="#E0B068"/>' + P('M25 26h4v26h-4z', '#63A096') + S('M34 33q4 3 0 6t0 6', '#F1E4CE', 2.200),
  grip: P('M21 6Q32 2 41 8Q47 14 44 26Q42 33 44 41Q46 55 33 58Q21 60 20 46Q20 38 18 29Q13 11 21 6Z', '#39435F') + S('M19 15L43 21M43 14L18 23M19 42L45 48M44 41L21 51', '#E0B068', 2.400) + '<g fill="#EDEFF5"><circle cx="31" cy="18" r="2.400"/><circle cx="31" cy="46" r="2.400"/><circle cx="24" cy="13" r="1.800"/><circle cx="38" cy="25" r="1.800"/><circle cx="26" cy="53" r="1.800"/><circle cx="38" cy="39" r="1.800"/></g>'
};
const art = k => `<svg class="ca" viewBox="0 0 64 64" aria-hidden="true">${ART[k]}</svg>`;
window.WX = { Z, NAME, load, cells, brief, span, main, parts, outfit, icon, art, met, blend, rainy };
})();
