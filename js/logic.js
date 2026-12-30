// Calculations on stored data. No DOM in here.
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const today = () => iso(new Date());
const dow = s => (toDate(s).getDay() + 6) % 7;
const monday = s => addDays(s, -dow(s));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => a.length ? sum(a) / a.length : null;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

const profile = () => ({ ...PROFILE, ...(Store.data.profile || {}) });
const byPrefix = p => Object.entries(Store.data).filter(([k]) => k.startsWith(p)).map(([id, v]) => ({ id, ...v }));
const sessions = () => byPrefix('s_').sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.t0 || 0) - (b.t0 || 0));
const doneSessions = () => sessions().filter(s => s.st === 'done');
const activeSession = () => sessions().find(s => s.st === 'active');
const day = date => ({ foods: [], ...(Store.data['d_' + date] || {}) });
const exercise = id => EX[id] || (Store.data[id] ? { cue: '', alt: [], step: 2.5, unit: '', ...Store.data[id], id } : { id, name: 'Verwijderde oefening', group: '', metric: 'kg', step: 2.5, unit: '', cue: '', alt: [] });
const allExercises = () => [...Object.values(EX), ...byPrefix('x_').map(x => exercise(x.id))].sort((a, b) => a.name.localeCompare(b.name));
const allFoods = () => [...byPrefix('c_'), ...FOODS].sort((a, b) => a.n.localeCompare(b.n));

/** Plan week for a date: 0 before the start, 13 after the cycle. */
const planWeek = date => { const n = daysBetween(profile().start, date); return n < 0 ? 0 : Math.min(13, Math.floor(n / 7) + 1); };
/** Planned session type, or null outside the 12-week cycle. */
const plannedType = date => { const w = planWeek(date); if (w < 1 || w > 12) return Store.data['p_' + date]?.type || null; return Store.data['p_' + date]?.type || profile().week[dow(date)]; };
const sessionOn = (date, list = doneSessions()) => list.find(s => s.date === date && !s.extra);
/** RPE in plain words: repetitions left for lifts, feeling for cardio. */
const left = rpe => rpe <= 5 ? 'heel licht' : rpe >= 9.8 ? 'alles geven' : rpe % 1 ? `houd ${Math.floor(10 - rpe)} à ${Math.ceil(10 - rpe)} over` : `houd er ${10 - rpe} over`;
const effort = rpe => rpe <= 5 ? 'rustig' : rpe <= 7 ? 'stevig' : rpe <= 8.5 ? 'zwaar' : 'maximaal';

/** Estimated 1RM (Epley, corrected for reps in reserve). An indication, not a measurement. */
const e1rm = (s, target) => s.k && s.r ? s.k * (1 + (s.r + 10 - (s.p || target || 8)) / 30) : 0;
/** Every completed set block of one exercise, oldest first. */
function history(ex, list = doneSessions()) {
  const out = [];
  list.forEach(s => s.items.filter(i => i.x === ex).forEach(i => {
    if (i.sets) {
      const sets = i.sets.filter(t => t.d); if (!sets.length) return;
      out.push({ id: s.id, date: s.date, sets, rpe: i.rpe, best: Math.max(...sets.map(t => e1rm(t, i.rpe))), top: Math.max(...sets.map(t => t.k || 0)), reps: Math.max(...sets.map(t => t.r || 0)), vol: sum(sets.map(t => (t.k || 0) * (t.r || 0))) });
    } else if (i.d) out.push({ id: s.id, date: s.date, min: i.min || 0, dist: i.dist || 0, p: i.p });
  }));
  return out;
}
/** Recovery 1-5 from today's check-in, or null. */
const readiness = date => { const r = day(date).r; return r && r.s && r.e && r.m ? (r.s + r.e + r.m) / 3 : null; };

/** Weight suggestion with its reason. Never raises the load after a hard session or poor recovery. */
function suggest(ex, item, date) {
  const e = exercise(ex), reps = parseInt(item.reps) || 8, h = history(ex).filter(x => x.date < date || x.date === date);
  if (e.metric === 'cardio' || e.metric === 'time') return null;
  if (!h.length || !h[h.length - 1].top) return { kg: null, why: e.metric === 'bw' ? 'Eigen gewicht. Extra kilo’s zijn optioneel.' : `Eerste keer: kies een gewicht waarbij je ${Math.max(1, Math.round(10 - item.rpe))} herhalingen overhoudt.` };
  const last = h[h.length - 1], top = last.sets.reduce((a, b) => (b.k || 0) > (a.k || 0) ? b : a), lastTxt = `Laatst ${fmt(top.k)} kg × ${top.r ?? '?'}${e.metric === 'carry' ? ' m' : ''}${top.p && top.p >= (last.rpe || 8) + .9 ? ', dat was zwaar' : ''}.`;
  const r = readiness(date), round = v => Math.max(e.step, Math.round(v / e.step) * e.step);
  if (r !== null && r < 2.5) return { kg: round(top.k * 0.9), why: `${lastTxt} Je herstel is laag, dus 10% lichter vandaag.` };
  if (e.metric !== 'kg') return { kg: top.k, why: lastTxt };
  if (daysBetween(last.date, date) > 21) return { kg: round(top.k * 0.9), why: `${lastTxt} Dat is even geleden, dus bouw rustig op.` };
  let kg = round(Math.max(...h.slice(-3).map(x => x.best)) / (1 + (reps + 10 - item.rpe) / 30));
  const hard = top.p && top.p >= (last.rpe || 8) + 1;
  if (hard && kg > top.k) return { kg: top.k, why: `${lastTxt} Daarom geen verhoging.` };
  const cap = Math.max(top.k + e.step, Math.floor(top.k * 1.075 / e.step) * e.step); if (kg > cap) kg = cap;
  return { kg, why: `${lastTxt} Neem dit gewicht en ${left(item.rpe)}.` };
}

/** Personal records in order of date. The first time counts as a baseline, not a record. */
function records(list = doneSessions()) {
  const best = {}, out = [];
  const check = (key, v, s, label, val) => { if (!v) return; if (best[key] && v > best[key] * 1.001) out.push({ date: s.date, sid: s.id, x: key.split(':')[0], label, val }); best[key] = Math.max(best[key] || 0, v); };
  list.forEach(s => s.items.forEach(i => {
    const e = exercise(i.x);
    if (i.sets) {
      const t = i.sets.filter(q => q.d); if (!t.length) return;
      if (e.metric === 'kg') { const b = t.reduce((a, c) => e1rm(c, i.rpe) > e1rm(a, i.rpe) ? c : a); check(i.x + ':1', e1rm(b, i.rpe), s, 'Sterkste set', `${fmt(b.k)} kg × ${b.r}`); }
      else if (e.metric === 'carry') { const b = t.reduce((a, c) => (c.k || 0) > (a.k || 0) ? c : a); check(i.x + ':k', b.k, s, 'Zwaarste gewicht', `${fmt(b.k)} kg`); }
      else { const m = Math.max(...t.map(q => q.r || 0)); check(i.x + ':r', m, s, e.metric === 'time' ? 'Langste tijd' : 'Meeste herhalingen', m + (e.metric === 'time' ? ' sec' : '×')); }
    } else if (i.d && e.unit) {
      check(i.x + ':d', i.dist, s, 'Langste afstand', `${fmt(i.dist, 2)} ${e.unit}`);
      if (i.x === 'run' && i.dist >= 1 && i.min) check('run:v', i.dist / i.min, s, 'Snelste tempo', pace(i.min / i.dist) + ' /km');
    }
  }));
  return out;
}
const pace = m => `${Math.floor(m + 1e-9)}:${String(Math.floor((m % 1) * 60 + 1e-6)).padStart(2, '0')}`;
const volume = s => sum(s.items.filter(i => i.sets && exercise(i.x).metric === 'kg').flatMap(i => i.sets.filter(t => t.d).map(t => (t.k || 0) * (t.r || 0))));
const cardioMin = s => sum(s.items.filter(i => !i.sets && i.d && i.x !== 'mob').map(i => i.min || 0));

/** Planned training days in a period, up to and including `to`. */
function adherence(from, to) {
  const list = doneSessions(); let plan = 0, done = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) { const t = plannedType(d); if (t && t !== 'rest') { const ok = sessionOn(d, list); if (d === today() && !ok) continue; plan++; if (ok) done++; } }
  return { plan, done, pct: plan ? done / plan * 100 : null };
}
function streak() {
  const list = doneSessions(); let n = 0;
  for (let d = today(), i = 0; i < 400; d = addDays(d, -1), i++) {
    const t = plannedType(d), ok = sessionOn(d, list);
    if (ok) n++; else if (t && t !== 'rest' && d !== today()) break; else if (!t && d < profile().start) break;
  }
  return n;
}
const weights = () => byPrefix('d_').filter(d => d.w).map(d => ({ date: d.id.slice(2), v: d.w })).sort((a, b) => a.date < b.date ? -1 : 1);
const currentWeight = () => weights().at(-1)?.v ?? profile().weight;

function targets() {
  const p = profile(), w = currentWeight(), rest = 10 * w + 6.25 * p.height - 5 * p.age + { m: 5, v: -161, g: -78 }[p.sex];
  const k = p.kcal || Math.round((rest * p.act - p.deficit) / 10) * 10, pr = Math.round(w * p.protein), f = Math.round(w * p.fat);
  return { k, p: pr, f, c: Math.max(0, Math.round((k - 4 * pr - 9 * f) / 4)) };
}
const eaten = date => day(date).foods.reduce((a, f) => ({ k: a.k + f.k, p: a.p + f.p, c: a.c + f.c, f: a.f + f.f }), { k: 0, p: 0, c: 0, f: 0 });

/** Performance score over the last 28 days. Each pillar 0-100 with an explanation. */
function score() {
  const t = today(), from = addDays(t, -27), list = doneSessions(), rec = list.filter(s => s.date >= from && s.date <= t);
  if (rec.length < 3) return null;
  const lifts = ['bench', 'squat', 'rdl', 'row'], gains = lifts.map(x => { const h = history(x, list).filter(q => q.best); return h.length > 1 ? h.at(-1).best / h[0].best - 1 : null; }).filter(v => v !== null);
  const strong = rec.filter(s => volume(s) > 0).length, mins = sum(rec.map(cardioMin)), far = Math.max(0, ...history('run', list).map(h => h.dist)), mob = rec.filter(s => s.items.some(i => i.x === 'mob' && i.d)).length, ad = adherence(from, t);
  const parts = [
    ['Kracht', clamp(strong / 12 * 60 + clamp((avg(gains) || 0) * 400, 0, 40)), `${strong} van 12 krachttrainingen, en ${fmt((avg(gains) || 0) * 100)}% verandering in je hoofdoefeningen.`],
    ['Conditie', clamp(mins / 480 * 60 + far / 5 * 40), `${Math.round(mins)} van 480 conditieminuten, en je langste loop is ${fmt(far, 1)} van 5 km.`],
    ['Mobiliteit', clamp(mob / 4 * 100), `${mob} van 4 mobiliteitssessies.`],
    ['Discipline', ad.pct ?? 0, `${ad.done} van ${ad.plan} geplande trainingen gedaan.`]
  ];
  return { total: Math.round(avg(parts.map(p => p[1]))), parts };
}
function milestones() {
  const list = doneSessions(), far = Math.max(0, ...history('run', list).map(h => h.dist)), top = x => Math.max(0, ...history(x, list).map(h => h.top || 0));
  const n = x => history(x, list).length, w = currentWeight();
  return [['3 km hardlopen', far, 3, 'km'], ['5 km hardlopen', far, 5, 'km'], ['8 km hardlopen: de loopafstand van HYROX', far, 8, 'km'], ['10 HYROX-blokken afgerond', n('hyrox'), 10, ''], ['Farmer’s carry met 2 × 24 kg', top('carry'), 24, 'kg'], ['12 mobiliteitssessies', n('mob'), 12, ''], ['Squat met je eigen gewicht', top('squat'), Math.round(w), 'kg']];
}

/** In-memory sample data so the app can be explored. Never stored. */
function demoData() {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const out = {}, t = today(), start = addDays(monday(t), -35), base = { bench: 80, row: 70, ohp: 24, legpress: 160, facepull: 25, pallof: 15, squat: 90, rdl: 85, bulgarian: 16, legcurl: 45, calf: 70, deadbug: 0, carry: 24, pullup: 0, incline: 26, csrow: 26, lateral: 9 };
  out.profile = { ...PROFILE, ...(Store.docs.profile || {}), start, week: WEEK, kcal: null };
  for (let d = start, i = 0; d <= t; d = addDays(d, 1), i++) {
    const w = Math.floor(i / 7) + 1, type = WEEK[i % 7], food = [];
    MENU.forEach(([m, n, g]) => { if (d === t && m > 1) return; if (rnd() < .1) return; food.push(portion(FOODS.find(f => f.n === n), Math.round(g * (.85 + rnd() * .25)), m)); });
    out['d_' + d] = { w: Math.round((78 - i * .06 + rnd() * .8) * 10) / 10, foods: food, r: { s: 3 + Math.round(rnd() * 2), e: 3 + Math.round(rnd()), m: 2 + Math.round(rnd() * 2) } };
    if (type === 'rest' || d === t || i === 10 || i === 23) continue;
    const items = planItems(type, w);
    items.forEach(it => {
      if (it.sets) it.sets.forEach(q => { const e = EX[it.x], heavy = 1 + w * .02; q.r = parseInt(it.reps) + (rnd() < .3 ? 1 : 0); q.k = base[it.x] ? Math.round(base[it.x] * heavy / e.step) * e.step : null; q.p = it.rpe; q.d = 1; });
      else { it.d = 1; it.p = it.rpe; it.min = { run: 14 + w, swim: 24 + w * 2, kick: 60, mob: 18, hyrox: 9 + w }[it.x]; it.dist = { run: Math.round((1.2 + w * .22) * 10) / 10, swim: 500 + w * 80 }[it.x] || null; }
    });
    out['s_demo' + i] = { date: d, type, title: TYPES[type].name, week: w, st: 'done', t0: i, dur: TYPES[type].min + Math.round(rnd() * 10 - 5), rpe: 7, note: '', items };
  }
  // one invented loop, so the route screen can be explored
  const runS = Object.values(out).filter(s => s.items?.some(i => i.x === 'run')).at(-1);
  if (runS) { const it = runS.items.find(i => i.x === 'run'), n = 260, L = it.dist * 1000, pts = []; let s = 0; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI, R = 1 + .22 * Math.sin(3 * a + 1) + .12 * Math.cos(5 * a); pts.push({ x: Math.cos(a) * R * 1.35, y: Math.sin(a) * R }); } const len = sum(pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y))), seg = pts.map((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) / len * it.min * 60 * (1 + .28 * Math.sin(i / 19)); return { la: p.y * L / len / 111320, lo: p.x * L / len / 111320, e: null, t: toDate(runS.date).getTime() / 1000 + 36000 + s }; }); out.r_demo = Track.build([seg], 'demo', { sec: it.min * 60, dist: L }); it.route = 'r_demo'; }
  return out;
}
const portion = (f, g, m) => ({ m, n: f.n, g, k: f.k * g / 100, p: f.p * g / 100, c: f.c * g / 100, f: f.f * g / 100, v: f.v ? 1 : 0 });
const fmt = (v, d = 1) => v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('nl-NL', { maximumFractionDigits: d });
