const $ = id => document.getElementById(id);
const L = localStorage;
let mem = {};
try { mem = JSON.parse(L.getItem('tallix_mem')) || {}; } catch (e) { mem = {}; }
const saveMem = () => L.setItem('tallix_mem', JSON.stringify(mem));

const num = s => {
  if (s == null) return NaN;
  s = String(s).trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return NaN;
  const x = Number(s);
  return isFinite(x) ? x : NaN;
};
const ok = (...a) => a.every(x => !isNaN(x));
const f = (x, d = 2) => (isNaN(x) || !isFinite(x)) ? '—' : x.toLocaleString('en-US', {maximumFractionDigits: d});
const hm = h => {
  if (!isFinite(h) || h < 0) return '—';
  const m = Math.round(h * 60);
  return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
};
const dur = s => {
  s = String(s || '').trim();
  if (!s) return NaN;
  if (s.includes(':')) {
    const [a, b] = s.split(':');
    const h = num(a), m = num(b || '0');
    return ok(h, m) ? h + m / 60 : NaN;
  }
  return num(s);
};
const tmin = s => {
  if (!/^\d{1,2}:\d{2}$/.test(s || '')) return NaN;
  const [a, b] = s.split(':').map(Number);
  return a * 60 + b;
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- calculators ---------- */
const jobF = g => [
  {k: 'inc' + g, l: 'Monthly pay'},
  {k: 'h' + g, l: 'Work hours / day', u: 'h', g},
  {k: 'c' + g, l: 'Commute / day (round trip)', u: 'min', g},
  {k: 'tc' + g, l: 'Travel cost / month (optional)', g}
].map(x => ({...x, g}));

const CALCS = [
{id: 'pct', glyph: '%', title: 'Percent & discount', sub: 'Sale price, change, share', modes: [
  {name: 'Discount', fields: [{k: 'p', l: 'Price'}, {k: 'd', l: 'Discount', u: '%'}],
   run: v => { const p = num(v.p), d = num(v.d); if (!ok(p, d)) return [];
     const n = p * (1 - d / 100);
     return [{l: 'New price', v: f(n), big: 1}, {l: 'You save', v: f(p - n)}]; }},
  {name: 'Change %', fields: [{k: 'a', l: 'Before'}, {k: 'b', l: 'After'}],
   run: v => { const a = num(v.a), b = num(v.b); if (!ok(a, b) || a === 0) return [];
     const c = (b - a) / a * 100;
     return [{l: c >= 0 ? 'Increase' : 'Decrease', v: f(Math.abs(c)) + ' %', big: 1}, {l: 'Difference', v: f(b - a)}]; }},
  {name: 'X% of Y', fields: [{k: 'x', l: 'Percent', u: '%'}, {k: 'y', l: 'Of'}],
   run: v => { const x = num(v.x), y = num(v.y); if (!ok(x, y)) return [];
     return [{l: 'Result', v: f(x / 100 * y), big: 1}]; }},
  {name: 'Part of whole', fields: [{k: 'a', l: 'Part'}, {k: 'b', l: 'Whole'}],
   run: v => { const a = num(v.a), b = num(v.b); if (!ok(a, b) || b === 0) return [];
     return [{l: 'Share', v: f(a / b * 100) + ' %', big: 1}]; }}
]},
{id: 'unit', glyph: '⚖', title: 'Unit price', sub: 'Which one is cheaper?', modes: [
  {name: 'Compare', hint: 'Use the same unit for both quantities (e.g. both in g, or both in l).',
   fields: [{k: 'pa', l: 'Price A'}, {k: 'qa', l: 'Quantity A'}, {k: 'pb', l: 'Price B'}, {k: 'qb', l: 'Quantity B'}],
   run: v => { const pa = num(v.pa), qa = num(v.qa), pb = num(v.pb), qb = num(v.qb);
     const A = ok(pa, qa) && qa > 0 ? pa / qa : NaN, B = ok(pb, qb) && qb > 0 ? pb / qb : NaN;
     const r = [];
     if (!isNaN(A)) r.push({l: 'A per unit', v: f(A, 4)});
     if (!isNaN(B)) r.push({l: 'B per unit', v: f(B, 4)});
     if (!isNaN(A) && !isNaN(B)) {
       if (A === B) r.unshift({l: 'Result', v: 'Same price', big: 1});
       else { const w = A < B ? 'A' : 'B', hi = Math.max(A, B), lo = Math.min(A, B);
         r.unshift({l: 'Cheaper', v: w, big: 1}, {l: 'You save per unit', v: f((hi - lo) / hi * 100, 1) + ' %'}); }
     }
     return r; }}
]},
{id: 'fuel', glyph: 'L', title: 'Fuel', sub: 'Consumption, trip cost', modes: [
  {name: 'Consumption', fields: [{k: 'l', l: 'Fuel filled', u: 'l'}, {k: 'km', l: 'Distance', u: 'km'}, {k: 'price', l: 'Price per liter (optional)', r: 1}],
   run: v => { const l = num(v.l), km = num(v.km), p = num(v.price); if (!ok(l, km) || km <= 0) return [];
     const c = l / km * 100, r = [{l: 'Consumption', v: f(c) + ' l/100 km', big: 1}];
     if (!isNaN(p)) r.push({l: 'Cost per 100 km', v: f(c * p)}, {l: 'Cost per km', v: f(c * p / 100, 3)}, {l: 'Cost of this fill', v: f(l * p)});
     return r; }},
  {name: 'Trip cost', fields: [{k: 'km', l: 'Distance', u: 'km'}, {k: 'cons', l: 'Consumption', u: 'l/100 km', r: 1}, {k: 'price', l: 'Price per liter', r: 1}],
   run: v => { const km = num(v.km), c = num(v.cons), p = num(v.price); if (!ok(km, c)) return [];
     const l = km * c / 100, r = [{l: 'Fuel needed', v: f(l) + ' l', big: 1}];
     if (!isNaN(p)) r.push({l: 'Trip cost', v: f(l * p)});
     return r; }}
]},
{id: 'mix', glyph: '1:4', title: 'Mix ratio', sub: 'Paint, glue, mixes', modes: [
  {name: 'Total amount', fields: [{k: 'a', l: 'Part A', r: 1, def: '1'}, {k: 'b', l: 'Part B', r: 1, def: '4'},
    {k: 'tot', l: 'Total amount needed'}, {k: 'unit', l: 'Unit', t: 'sel', o: ['ml', 'l', 'g', 'kg'], r: 1, def: 'ml'}],
   run: v => { const a = num(v.a), b = num(v.b), t = num(v.tot); if (!ok(a, b, t) || a + b <= 0) return [];
     return [{l: 'Part A', v: f(t * a / (a + b)) + ' ' + v.unit, big: 1}, {l: 'Part B', v: f(t * b / (a + b)) + ' ' + v.unit, big: 1}]; }},
  {name: 'I have one part', fields: [{k: 'a', l: 'Part A', r: 1, def: '1'}, {k: 'b', l: 'Part B', r: 1, def: '4'},
    {k: 'side', l: 'I have', t: 'sel', o: ['A', 'B'], def: 'A'}, {k: 'have', l: 'Amount I have'},
    {k: 'unit', l: 'Unit', t: 'sel', o: ['ml', 'l', 'g', 'kg'], r: 1, def: 'ml'}],
   run: v => { const a = num(v.a), b = num(v.b), h = num(v.have); if (!ok(a, b, h) || a <= 0 || b <= 0) return [];
     const A = v.side === 'A' ? h : h * a / b, B = v.side === 'B' ? h : h * b / a;
     return [{l: v.side === 'A' ? 'B needed' : 'A needed', v: f(v.side === 'A' ? B : A) + ' ' + v.unit, big: 1},
             {l: 'Total mix', v: f(A + B) + ' ' + v.unit}]; }}
]},
{id: 'work', glyph: 'h', title: 'Work time', sub: 'Hours, pay, job compare', modes: [
  {name: 'Hours & pay', fields: [{k: 'st', l: 'Start', t: 'time'}, {k: 'en', l: 'End', t: 'time'},
    {k: 'br', l: 'Break', u: 'min', def: '0'}, {k: 'rate', l: 'Hourly rate (optional)', r: 1}],
   run: v => { const s = tmin(v.st), e = tmin(v.en), b = num(v.br) || 0, rt = num(v.rate); if (!ok(s, e)) return [];
     let m = e - s; if (m <= 0) m += 1440; m -= b; if (m < 0) return [];
     const h = m / 60, r = [{l: 'Worked', v: hm(h) + ' h', big: 1}, {l: 'Decimal hours', v: f(h)}];
     if (!isNaN(rt)) r.push({l: 'Pay', v: f(h * rt)});
     return r; }},
  {name: 'Job compare', hint: 'Real hourly rate = pay ÷ all the time the job takes, commute included. Use the same currency for both. Fill in only A to see one job.',
   fields: [{k: 'days', l: 'Work days / month', r: 1, def: '22'}, ...jobF('A'), ...jobF('B')], grouped: true,
   run: v => {
     const days = num(v.days);
     const J = g => { const inc = num(v['inc' + g]), h = num(v['h' + g]);
       if (!ok(inc, h, days) || h <= 0 || days <= 0) return null;
       const c = num(v['c' + g]) || 0, tc = num(v['tc' + g]) || 0;
       const daily = h + c / 60, mon = daily * days, net = inc - tc;
       return {daily, mon, net, rate: net / mon}; };
     const A = J('A'), B = J('B');
     if (!A && !B) return [];
     const pr = fn => [A ? 'A ' + fn(A) : null, B ? 'B ' + fn(B) : null].filter(Boolean).join('  ·  ');
     const r = [{l: 'Real hourly rate', v: pr(j => f(j.rate)), big: 1},
       {l: 'Time per day', v: pr(j => hm(j.daily) + ' h')},
       {l: 'Time per month', v: pr(j => f(j.mon, 1) + ' h')},
       {l: 'Net pay per month', v: pr(j => f(j.net))}];
     if (A && B) {
       if (Math.abs(A.rate - B.rate) >= 0.005)
         r.push({l: 'Better hourly rate', v: 'Job ' + (A.rate > B.rate ? 'A' : 'B') + ' (+' + f(Math.abs(A.rate - B.rate)) + ' / h)'});
       if (A.net !== B.net) {
         const [hn, h, ln, l] = A.net > B.net ? ['A', A, 'B', B] : ['B', B, 'A', A];
         const dt = h.mon - l.mon, dm = h.net - l.net;
         if (dt > 0) {
           const p = dm / dt;
           r.push({l: 'Price of the extra hours', v: f(p) + ' / h',
             n: `Job ${hn} pays ${f(dm)} more per month, but takes ${f(dt, 1)} more hours (${f(dt / days, 1)} h per day). That is ${p < l.rate ? 'less' : 'more'} than the ${f(l.rate)} per hour you earn at job ${ln}.`});
         } else r.push({l: 'Trade-off', v: '', n: `Job ${hn} pays more and takes less time.`});
       } else if (A.mon !== B.mon)
         r.push({l: 'Trade-off', v: '', n: `Same pay, but job ${A.mon < B.mon ? 'A' : 'B'} takes ${f(Math.abs(A.mon - B.mon), 1)} fewer hours per month.`});
     }
     return r; }}
]},
{id: 'stats', glyph: 'x̄', title: 'Average & stats', sub: 'Average, min, max, sum', modes: [
  {name: 'Numbers', hint: 'Separate numbers with spaces, new lines or ; (a comma counts as a decimal point).',
   fields: [{k: 'n', l: 'Numbers', t: 'area'}],
   run: v => { const a = String(v.n || '').split(/[\s;]+/).map(num).filter(x => !isNaN(x));
     if (!a.length) return [];
     const s = a.reduce((x, y) => x + y, 0), so = [...a].sort((x, y) => x - y), n = so.length;
     const med = n % 2 ? so[(n - 1) / 2] : (so[n / 2 - 1] + so[n / 2]) / 2;
     return [{l: 'Average', v: f(s / n, 4), big: 1}, {l: 'Count', v: String(n)}, {l: 'Sum', v: f(s, 4)},
       {l: 'Smallest', v: f(so[0], 4)}, {l: 'Largest', v: f(so[n - 1], 4)}, {l: 'Median', v: f(med, 4)}, {l: 'Range', v: f(so[n - 1] - so[0], 4)}]; }}
]},
{id: 'travel', glyph: '→', title: 'Travel', sub: 'Distance, speed, time', modes: [
  {name: 'Trip', hint: 'Fill in two of the three: distance, speed, time. The third is calculated. Time can be 1:30 or 1.5 (hours).',
   fields: [{k: 'd', l: 'Distance', u: 'km'}, {k: 's', l: 'Speed', u: 'km/h'}, {k: 't', l: 'Time', t: 'dur', p: 'h:mm'},
     {k: 'buf', l: 'Buffer (traffic, stops)', u: '%', r: 1, def: '15'}, {k: 'start', l: 'Departure (optional)', t: 'time'}],
   run: v => { const d = num(v.d), s = num(v.s), t = dur(v.t), buf = num(v.buf) || 0;
     const known = [d, s, t].filter(x => !isNaN(x)).length;
     if (known < 2) return [];
     if (known === 3) return [{l: 'Clear one field', v: '', n: 'Leave one of distance, speed or time empty to calculate it.'}];
     const r = []; let time = t;
     if (isNaN(d)) { if (s <= 0 && t <= 0) return []; r.push({l: 'Distance', v: f(s * t) + ' km', big: 1}); }
     else if (isNaN(s)) { if (t <= 0) return []; r.push({l: 'Speed', v: f(d / t) + ' km/h', big: 1}); }
     else { if (s <= 0) return []; time = d / s; r.push({l: 'Time', v: hm(time) + ' h', big: 1}); }
     const real = time * (1 + buf / 100);
     r.push({l: 'With ' + f(buf, 1) + ' % buffer', v: hm(real) + ' h'});
     const st = tmin(v.start);
     if (!isNaN(st)) { const tot = st + real * 60, m = Math.round(tot) % 1440, days = Math.floor(Math.round(tot) / 1440);
       r.push({l: 'Arrival', v: String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + (days ? ' (+' + days + ' d)' : '')}); }
     return r; }}
]}
];

/* ---------- UI ---------- */
let cur = null, mi = 0, vals = {};

function buildHome() {
  $('home').innerHTML = CALCS.map(c =>
    `<a class="cd" href="#${c.id}"><i>${c.glyph}</i><b>${c.title}</b><small>${c.sub}</small></a>`).join('');
}

function fieldHtml(f) {
  const id = 'f_' + f.k, val = esc(vals[f.k] ?? '');
  let inp;
  if (f.t === 'sel') inp = `<select id="${id}">${f.o.map(o => `<option ${vals[f.k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  else if (f.t === 'area') inp = `<textarea id="${id}" inputmode="text" placeholder="e.g. 12 15 9,5 20">${val}</textarea>`;
  else if (f.t === 'time') inp = `<input id="${id}" type="time" value="${val}">`;
  else inp = `<input id="${id}" inputmode="${f.t === 'dur' ? 'text' : 'decimal'}" value="${val}" placeholder="${f.p || ''}" autocomplete="off">`;
  return `<label class="fl"><span>${f.l}</span><div class="iw">${inp}${f.u ? `<b>${f.u}</b>` : ''}</div></label>`;
}

function buildMode() {
  const m = cur.modes[mi];
  vals = {};
  m.fields.forEach(f => {
    const key = cur.id + '.' + f.k;
    vals[f.k] = f.r && mem[key] != null ? mem[key] : (f.def ?? '');
    if (f.t === 'sel' && !vals[f.k]) vals[f.k] = f.o[0];
  });
  $('tabs').innerHTML = cur.modes.length > 1
    ? cur.modes.map((x, i) => `<button class="tab ${i === mi ? 'on' : ''}" data-i="${i}">${x.name}</button>`).join('') : '';
  $('hint').textContent = m.hint || '';
  $('hint').style.display = m.hint ? 'block' : 'none';
  if (m.grouped) {
    const shared = m.fields.filter(f => !f.g), a = m.fields.filter(f => f.g === 'A'), b = m.fields.filter(f => f.g === 'B');
    $('fields').innerHTML = shared.map(fieldHtml).join('') +
      `<div class="two"><div><h3>Job A</h3>${a.map(fieldHtml).join('')}</div><div><h3>Job B</h3>${b.map(fieldHtml).join('')}</div></div>`;
  } else $('fields').innerHTML = `<div class="grid">${m.fields.map(fieldHtml).join('')}</div>`;
  calc();
}

function calc() {
  let rows = [];
  try { rows = cur.modes[mi].run(vals); } catch (e) { rows = []; }
  $('res').innerHTML = rows.length
    ? rows.map(r => (r.v !== '' && r.v != null ? `<div class="rw ${r.big ? 'big' : ''}"><span>${r.l}</span><b>${r.v}</b></div>` : '') +
        (r.n ? `<div class="nt">${r.n}</div>` : '')).join('')
    : '<p class="hint" style="margin:0">Fill in the fields to see the result.</p>';
}

function onInput(e) {
  const id = e.target.id || '';
  if (!id.startsWith('f_')) return;
  const k = id.slice(2);
  vals[k] = e.target.value;
  const f = cur.modes[mi].fields.find(x => x.k === k);
  if (f && f.r) { mem[cur.id + '.' + k] = e.target.value; saveMem(); }
  calc();
}
$('fields').addEventListener('input', onInput);
$('fields').addEventListener('change', onInput);
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab');
  if (!b) return;
  mi = +b.dataset.i;
  mem['mode.' + cur.id] = mi;
  saveMem();
  buildMode();
});

function route() {
  const c = CALCS.find(x => x.id === location.hash.slice(1));
  if (!c) {
    cur = null;
    $('home').style.display = 'grid';
    $('calc').style.display = 'none';
    $('back').classList.remove('on');
    $('ht').style.display = '';
    $('ctitle').textContent = '';
    return;
  }
  cur = c;
  mi = Math.min(+mem['mode.' + c.id] || 0, c.modes.length - 1);
  $('home').style.display = 'none';
  $('calc').style.display = 'block';
  $('back').classList.add('on');
  $('ht').style.display = 'none';
  $('ctitle').textContent = c.title;
  buildMode();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

buildHome();
route();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
