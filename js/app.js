// Routing, actions and timers.
const NAV = [['today', 'Vandaag', 'house'], ['training', 'Training', 'dumbbell'], null, ['food', 'Voeding', 'utensils'], ['progress', 'Progressie', 'chart-line'], ['profile', 'Profiel', 'user']];
const UNDER = { workout: 'training', exercises: 'training', history: 'training', run: 'training' };
$('#me').innerHTML = icon('user');
const brand = `<svg viewBox="60 195 1960 380" role="img" aria-label="FORGE"><g>${LOGO.symbol}</g><g transform="translate(60 82)">${LOGO.word}</g></svg>`;
$('#top .logo').innerHTML = brand;

function render(keep) {
  const r = UI.route, y = scrollY;
  $('#nav').innerHTML = `<a class="logo" href="#today">${brand}</a>` + NAV.map(x => x ? `<a href="#${x[0]}" class="${x[0] === 'profile' ? 'desk' : ''}" ${x[0] === (UNDER[r] || r) ? 'aria-current="page"' : ''}>${icon(x[2], 22)}<span>${x[1]}</span></a>` : `<button class="add" data-a="quick" aria-label="Toevoegen"><b>${icon('plus', 26)}</b><span>Toevoegen</span></button>`).join('');
  document.body.classList.toggle('workout', r === 'workout' || r === 'run'); $('#demo').hidden = !Store.demo;
  if (Store.mode === 'loading') return;
  if (Store.mode === 'failed') { $('#main').innerHTML = empty('Je gegevens zijn nu niet bereikbaar. Controleer je verbinding en open de app opnieuw.'); return; }
  charts = []; $('#main').innerHTML = Views[r](); drawCharts(); Figure.fillThumbs(); drawMaps(); if (r === 'run') { Rec.paint(); Rec.listen(); } clock(); status();
  if (keep) scrollTo(0, y); else { scrollTo(0, 0); }
}
function route() {
  let h = location.hash.slice(1); if (!Views[h]) h = 'today';
  if (h === 'workout' && !Store.data[UI.cur]) { const a = activeSession(); if (a) UI.cur = a.id; else if (Store.mode !== 'loading') h = 'training'; }
  if (UI.route !== h || h !== 'workout') UI.open = null; UI.route = h; closeSheet(); render(); if (UI.focus) { const f = UI.focus; UI.focus = null; $(f)?.scrollIntoView({ block: 'center' }); }
}
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
function status() {
  $('#status').textContent = Store.demo ? '' : { offline: 'Geen verbinding. Wordt later opgeslagen.', lost: 'Opslag niet bereikbaar. Open de app opnieuw.', full: 'Opslag is vol.' }[Store.status] || (Store.mode === 'local' && window.claude ? 'Alleen op dit apparaat' : '');
}
document.addEventListener('forge-status', status);

// ---- helpers that change data
const cur = () => Store.data[UI.cur];
const saveCur = () => Store.put(UI.cur, cur());
const saveDay = (d, ch) => Store.put('d_' + d, { ...day(d), ...ch });
const saveProfile = ch => Store.put('profile', { ...profile(), ...ch });
const newId = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function begin(date, type, title) {
  const a = activeSession(); if (a) { UI.cur = a.id; toast('Rond eerst deze training af'); return go('workout'); }
  const id = newId('s'), w = planWeek(date);
  Store.put(id, { date, type, title: title || TYPES[type].name, week: w, st: 'active', t0: Date.now(), dur: null, rpe: null, note: '', items: planItems(type, w || 1) });
  UI.cur = id; go('workout');
}
const blankItem = x => { const m = exercise(x).metric; return m === 'cardio' ? { x, txt: '', rpe: 6, min: null, dist: null, p: null, d: 0 } : { x, reps: m === 'carry' ? '40 m' : m === 'time' ? '30 sec' : '10', rest: 90, rpe: 7, sets: [1, 2, 3].map(() => ({ k: null, r: null, p: null, d: 0 })) }; };

// ---- rest timer and workout clock
let restEnd = 0, restLen = 0, audio;
function startRest(sec) { restEnd = Date.now() + sec * 1000; restLen = sec; $('#rest').hidden = false; $('#rest').innerHTML = `<span class="n" id="rt" role="timer"></span><button data-a="rest-15">−15</button><button data-a="rest+15">+15</button><button data-a="rest-x">Klaar</button><i></i>`; tickRest(); }
function tickRest() {
  if (!restEnd) return; const left = Math.ceil((restEnd - Date.now()) / 1000);
  if (left <= 0) { restEnd = 0; $('#rest').hidden = true; toast('Rust voorbij. Volgende set.'); try { navigator.vibrate?.([200, 100, 200]); } catch {} beep(); return; }
  $('#rt').textContent = pace(left / 60); $('#rest i').style.width = clamp(left / restLen * 100) + '%';
}
function beep() { if (!audio || !profile().sound) return; [0, .22].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.2, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .18); o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .2); }); }
function clock() { const e = $('#clock'); if (e && cur()) { const s = Math.max(0, Math.floor((Date.now() - cur().t0) / 1000)), h = Math.floor(s / 3600); e.textContent = (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); } document.querySelectorAll('[data-t0]').forEach(x => { x.textContent = clockTxt((Date.now() - x.dataset.t0) / 1000); }); }
setInterval(() => { tickRest(); clock(); }, 500);

// ---- food sheet
const F = { meal: 0, edit: null, pick: null };
const recentFoods = () => { const n = []; byPrefix('d_').sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 14).forEach(d => (d.foods || []).forEach(f => { if (f.g && !n.includes(f.n)) n.push(f.n); })); return n; };
/** The amount used last time, else the usual portion. */
const lastGram = f => { const d = byPrefix('d_').sort((a, b) => a.id < b.id ? 1 : -1).find(x => x.foods?.some(y => y.n === f.n && y.g)); return d ? d.foods.findLast(y => y.n === f.n && y.g).g : f.g || 100; };
function foodList(q = '') {
  const all = allFoods(), rec = recentFoods(), s = q.trim().toLowerCase();
  const l = s ? all.filter(f => f.n.toLowerCase().includes(s)) : [...rec.map(n => all.find(f => f.n === n)).filter(Boolean).slice(0, 8), ...all.filter(f => !rec.slice(0, 8).includes(f.n))];
  return l.length ? `<div class="list">${l.map(f => `<div><button class="g" style="text-align:left" data-a="pick-food" data-v="${esc(f.n)}">${esc(f.n)}<br><span class="mut">${fmt(lastGram(f), 0)} g · ${f.v ? '' : '≈ '}${fmt(f.k * lastGram(f) / 100, 0)} kcal</span></button><button class="plus" data-a="add-food-now" data-v="${esc(f.n)}" aria-label="${esc(f.n)} meteen toevoegen">${icon('plus', 20)}</button></div>`).join('')}</div>` : `<p class="mut">Niet gevonden. Maak hieronder een eigen product.</p>`;
}
function foodSheet(meal) { F.meal = meal; sheet(esc(MEALS[meal]), `<div class="search">${icon('search')}<input id="fq" type="search" data-in="fq" placeholder="Zoek een product" aria-label="Zoek een product" autocomplete="off"></div><div class="grid2"><button class="btn sm" data-a="new-food">Eigen product</button><button class="btn sm" data-a="quick-food">Snelle invoer</button></div><p class="mut">Tik op de plus om meteen toe te voegen, of op de naam om de hoeveelheid te kiezen.</p><div id="flist">${foodList()}</div>`); }
function gramSheet(f, g, edit = null) {
  F.pick = f; F.edit = edit;
  sheet(esc(f.n), `<label class="f">Hoeveelheid (gram)<input id="grams" data-in="grams" inputmode="decimal" value="${fmt(g, 1)}"></label><div class="seg" style="margin:0;padding:0">${[...new Set([.5, 1, 1.5, 2].map(x => Math.round(f.g * x / 5) * 5))].filter(Boolean).map(x => `<button data-a="set-g" data-v="${x}">${x} g</button>`).join('')}</div><label class="f">Maaltijd<select id="fmeal">${MEALS.map((m, i) => `<option value="${i}" ${i === F.meal ? 'selected' : ''}>${m}</option>`).join('')}</select></label><p id="gout" class="n" style="font-size:18px"></p><p class="err" id="ferr"></p><button class="btn pri wide" data-a="save-food">${edit === null ? 'Toevoegen' : 'Opslaan'}</button>${edit === null ? '' : `<button class="btn wide bad" data-a="del-food">Verwijderen</button>`}`); gramOut();
}
function gramOut() { const g = num($('#grams').value) || 0, x = portion(F.pick, g, 0); $('#gout').innerHTML = `${fmt(x.k, 0)} kcal<br><span class="mut" style="font:400 14px var(--body)">${fmt(x.p)} g eiwit · ${fmt(x.c)} g koolhydraten · ${fmt(x.f)} g vet</span>`; }
const field = (id, n, v = '', extra = 'inputmode="decimal"') => `<label class="f">${n}<input id="${id}" value="${esc(v)}" ${extra}></label>`;
function quickSheet(f, edit = null) { F.edit = edit; sheet('Snelle invoer', `${field('q-n', 'Omschrijving', f?.n || '', 'maxlength="60" placeholder="Bijvoorbeeld: uit eten"')}<div class="grid2">${field('q-k', 'Kcal', fmt(f?.k, 0).replace('.', ''))}${field('q-p', 'Eiwit (g)', fmt(f?.p))}${field('q-c', 'Koolhydraten (g)', fmt(f?.c))}${field('q-f', 'Vet (g)', fmt(f?.f))}</div><p class="mut">Alleen kcal is verplicht. Een schatting is prima.</p><p class="err" id="ferr"></p><button class="btn pri wide" data-a="save-quick">Opslaan</button>${edit === null ? '' : `<button class="btn wide bad" data-a="del-food">Verwijderen</button>`}`); }
function putFood(entry) { const l = [...day(UI.food).foods]; if (F.edit === null) l.push(entry); else l[F.edit] = entry; saveDay(UI.food, { foods: l }); closeSheet(); render(true); toast(F.edit === null ? 'Toegevoegd' : 'Opgeslagen'); }

function exSheet(id) {
  const e = exercise(id), h = history(id), last = [...h].reverse().slice(0, 8), prs = records().filter(r => r.x === id).slice(-3).reverse(), v = x => x.sets ? (e.metric === 'kg' ? x.best : e.metric === 'carry' ? x.top : x.reps) : e.unit ? x.dist : x.min, pts = h.filter(v);
  sheet(esc(e.name), `${demoBox(id)}${e.cue && !DEMOS[id] ? `<p>${esc(e.cue)}</p>` : ''}${pts.length > 1 ? `<div class="card flat"><h3>${e.metric === 'kg' ? 'Geschat maximum' : 'Verloop'}</h3>${chart({ type: 'line', alt: e.name, unit: e.metric === 'kg' || e.metric === 'carry' ? 'kg' : e.sets ? 'herh.' : e.metric === 'cardio' ? e.unit || 'min' : e.metric === 'time' ? 'sec' : 'herh.', pts: pts.map(x => ({ l: dateTxt(x.date), v: v(x) })) })}</div>` : ''}${prs.length ? `<div class="list">${prs.map(prRow).join('')}</div>` : ''}<div><h3>Geschiedenis</h3>${last.length ? `<div class="list">${last.map(x => `<div><span class="g mut">${dateTxt(x.date)}</span><span class="n" style="text-align:right;font-weight:600">${x.sets ? x.sets.map(t => `${t.k ? fmt(t.k) + '×' : ''}${t.r ?? '?'}`).join('  ') : [x.min ? fmt(x.min) + ' min' : '', x.dist ? fmt(x.dist, 2) + ' ' + e.unit : ''].filter(Boolean).join(' · ')}</span></div>`).join('')}</div>` : '<p class="mut" style="margin-top:6px">Nog niet gedaan.</p>'}</div>${e.alt?.length ? `<div><h3>Alternatieven</h3><div class="row" style="flex-wrap:wrap;margin-top:8px">${e.alt.map(a => `<button class="btn sm" data-a="ex" data-v="${a}">${esc(exercise(a).name)}</button>`).join('')}</div></div>` : ''}${id.startsWith('x_') ? `<button class="btn wide bad" data-a="del-ex" data-v="${esc(id)}">Eigen oefening verwijderen</button>` : ''}`); playDemo();
}
let pickMode = null; // null = add, number = replace that item
const pickSheet = () => sheet(pickMode === null ? 'Oefening toevoegen' : 'Vervangen door', `<div class="search">${icon('search')}<input id="pq" type="search" data-in="pq" placeholder="Zoek een oefening" aria-label="Zoek een oefening" autocomplete="off"></div>${pickMode !== null && exercise(cur().items[pickMode].x).alt.length ? `<div><p class="mut">Goede alternatieven</p><div class="row" style="flex-wrap:wrap;margin-top:8px">${exercise(cur().items[pickMode].x).alt.map(a => `<button class="btn sm" data-a="pick-ex" data-v="${a}">${esc(exercise(a).name)}</button>`).join('')}</div></div>` : ''}<div id="plist">${exList('pick-ex')}</div>`);

let runFor = null;
/** After finishing an exercise: open the next one and bring it into view. */
function nextItem() { UI.open = null; render(true); const i = cur().st === 'active' ? cur().items.findIndex(x => !itemDone(x)) : -1; if (i >= 0) $('#it' + i).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
async function saveFile(filename, data) {
  if (STANDALONE) { const u = URL.createObjectURL(new Blob([data])), a = Object.assign(document.createElement('a'), { href: u, download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); return toast('Bestand opgeslagen'); }
  const dl = window.claude?.use ? await claude.use('downloads') : null;
  try { if (dl) { await dl.save({ filename, data }); toast('Bestand opgeslagen'); } else { await navigator.clipboard.writeText(data); toast('Gekopieerd. Plak het in een notitie.'); } } catch { toast('Niet opgeslagen'); }
}

// ---- actions
const A = {
  'fig-play': (d, b) => { b.innerHTML = icon(Figure.toggle() ? 'pause' : 'play'); }, 'fig-slow': (d, b) => b.setAttribute('aria-pressed', Figure.slow()), 'fig-turn': () => Figure.turn(),
  part: (d, b) => { document.querySelectorAll('.parts button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#stage').dataset.demo = d.v; $('#howto').innerHTML = howTo(d.v); $('#sheet').scrollTo({ top: 0 }); playDemo(); },
  close: closeSheet, 'ask-yes': () => { const f = askFn; closeSheet(); f(); },
  'demo-on': () => { Store.demo = demoData(); UI.cur = null; UI.food = UI.sel = today(); UI.week = monday(today()); go('today'); }, 'demo-off': () => { Store.demo = null; UI.cur = null; go('today'); render(); },
  start: d => begin(d.v, plannedType(d.v)), open: d => { UI.cur = d.v; go('workout'); }, leave: () => go(cur()?.date === today() && cur().st === 'active' ? 'today' : 'training'),
  'start-now': () => ask('Plan deze week starten?', `Je 12 weken beginnen dan op ${dateTxt(monday(today()), { weekday: 'long', day: 'numeric', month: 'long' })}. Eerdere dagen deze week tellen dan als gemist.`, 'Start nu', () => { saveProfile({ start: monday(today()) }); render(); }),
  'new-cycle': () => { const n = dow(today()) === 0 ? today() : addDays(monday(today()), 7); saveProfile({ start: n }); render(); toast('Nieuwe cyclus start op ' + dateTxt(n)); },
  adhoc: d => sheet('Losse training', `<div class="list">${['free', 'run', 'swim', 'kick', 'mob', 'upA', 'low', 'upB'].map(t => `<button data-a="adhoc-go" data-k="${t}" data-v="${d.v}"><span class="ico">${icon(TYPES[t].icon)}</span><span class="g">${TYPES[t].name}<br><span class="mut">${TYPES[t].focus}</span></span></button>`).join('')}</div>`),
  'adhoc-go': d => { closeSheet(); if (d.v > today()) return toast('Dat kan pas op de dag zelf'); begin(d.v, d.k); },
  'goto-day': d => { UI.sel = d.v; UI.week = monday(d.v); go('training'); }, 'sel-day': d => { UI.sel = d.v; render(true); },
  week: d => { if (d.v === '0') { UI.week = monday(today()); UI.sel = today(); } else { UI.week = addDays(UI.week, +d.v); UI.sel = addDays(UI.sel, +d.v); } render(true); }, 'hist-all': () => { UI.all = true; render(true); },
  move: d => { const t = plannedType(d.v), ds = DAYS.map((_, i) => addDays(monday(d.v), i)).filter(x => x !== d.v); sheet('Dag wijzigen', `<div><h3>Wissel ${esc(TYPES[t].name)} met</h3><div class="list">${ds.map(x => `<button data-a="swap" data-v="${d.v}" data-k="${x}"><span class="g">${LONG[dow(x)].replace(/^./, c => c.toUpperCase())}</span><span class="mut">${esc(TYPES[plannedType(x)]?.name || 'Niets')}</span></button>`).join('')}</div></div><label class="f">Of kies iets anders voor deze dag<select id="newtype" data-ch="newtype" data-k="${d.v}">${Object.entries(TYPES).filter(([k]) => k !== 'free').map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label><p class="mut">Je vaste week verander je bij Profiel.</p>`); },
  swap: d => { const a = plannedType(d.v), b = plannedType(d.k) || 'rest'; Store.put('p_' + d.v, { type: b }); Store.put('p_' + d.k, { type: a }); closeSheet(); render(true); toast('Trainingen gewisseld', () => { Store.put('p_' + d.v, { type: a }); Store.put('p_' + d.k, { type: b }); }); },

  quick: () => { const a = activeSession(), t = plannedType(today()), plan = t && t !== 'rest' && !sessionOn(today()), b = (act, ic, n, sub, attr = '') => `<button class="tile" data-a="${act}" ${attr}><span class="ico">${icon(ic, 22)}</span><strong>${n}</strong><span class="mut">${sub}</span></button>`;
    sheet('Wat wil je doen?', `<div class="tiles2">${a ? b('open', 'timer', 'Ga verder', esc(a.title), `data-v="${a.id}"`) : plan ? b('start', TYPES[t].icon, 'Start training', esc(TYPES[t].name), `data-v="${today()}"`) : b('adhoc', 'dumbbell', 'Losse training', 'Kies zelf', `data-v="${today()}"`)}${b('run-menu', 'footprints', 'Hardlopen', canGPS() ? 'Met GPS en route' : 'Route, afstand en tempo')}${b('add-now', 'utensils', 'Eten', MEALS[mealNow()])}${b('weight', 'scale', 'Gewicht', `Laatst ${fmt(currentWeight())} kg`)}${b('check', 'heart-pulse', 'Herstel', 'Hoe voel je je?')}${a || !plan ? b('ex-list', 'play', 'Oefeningen', 'Voorbeelden bekijken') : b('adhoc', 'plus', 'Losse training', 'Kies zelf', `data-v="${today()}"`)}</div>`); },
  'ex-list': () => go('exercises'),
  check: () => { const r = day(today()).r || {}, rd = readiness(today()); sheet('Hoe voel je je?', `${[['s', 'Hoe heb je geslapen?', 'Slecht', 'Heel goed'], ['e', 'Hoeveel energie heb je?', 'Leeg', 'Vol energie'], ['m', 'Hoe voelen je spieren?', 'Erg stijf', 'Fris']].map(([k, n, lo, hi]) => `<div><p style="margin-bottom:8px"><strong>${n}</strong></p><div class="scale">${[1, 2, 3, 4, 5].map(v => `<button data-a="ready" data-k="${k}" data-v="${v}" aria-pressed="${r[k] === v}" aria-label="${n} ${v} van 5">${v}</button>`).join('')}</div><p class="mut row sp" style="margin-top:4px"><span>${lo}</span><span>${hi}</span></p></div>`).join('')}${rd === null ? '' : `<p class="advice">${rd < 2.5 ? '<strong class="warn">Laag herstel.</strong> Je gewichten zijn vandaag 10% lager. Mobiliteit of wandelen is ook goed.' : '<strong class="lime">Je kunt trainen zoals gepland.</strong>'}</p><button class="btn pri wide" data-a="close">Klaar</button>`}`); },
  help: () => sheet('Zo werkt FORGE', `<ol class="how help">${[['Vandaag', 'Hier zie je je training en wat je nog kunt bijhouden.'], ['De groene plus', 'Hiermee voeg je overal snel iets toe: eten, gewicht, een loop of een training.'], ['Trainen', 'Tik op Start. Stel kilo en herhalingen in met min en plus en tik op Set klaar. Je rusttijd loopt vanzelf.'], ['Hoe ging het?', 'Kies makkelijk, goed of zwaar. Daarmee bepaalt FORGE je gewicht voor de volgende keer.'], ['Voorbeeld', 'Tik op een plaatje om de oefening te zien bewegen.'], ['Dag gemist?', 'Ga naar Training, kies de dag en tik op Wijzigen of Alsnog invullen.']].map(([a, b]) => `<li><strong>${a}</strong><span>${b}</span></li>`).join('')}</ol><button class="btn pri wide" data-a="close">Begrepen</button>`),
  toggle: d => { const c = $(`#it${d.i}`).classList.contains('open'); UI.open = c ? -1 : +d.i; render(true); $(`#it${d.i}`).scrollIntoView({ block: 'nearest' }); },
  step: d => { const e = $(`#s${d.i}-${d.j}${d.k}`), it = cur().items[d.i], x = exercise(it.x), st = d.k === 'r' ? (x.metric === 'carry' || x.metric === 'time' ? 5 : 1) : x.metric === 'bw' || x.metric === 'time' ? 2.5 : x.step, v = Math.max(0, (num(e.value) ?? num(e.placeholder) ?? 0) + st * d.v); e.value = fmt(v, 2); I.set(d, e.value); },
  feel: (d, b) => { const it = cur().items[d.i], t = d.j === '' ? it : it.sets[d.j], v = { easy: it.rpe - 2, ok: it.rpe, hard: Math.min(10, it.rpe + 1) }[d.v]; t.p = t.p === v ? null : v; saveCur(); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', t.p !== null && x === b)); },
  watch: d => { const it = cur().items[d.i]; if (it.t0) { it.min = Math.max(.1, Math.round((Date.now() - it.t0) / 6000) / 10); it.t0 = null; } else it.t0 = Date.now(); saveCur(); render(true); clock(); },
  tick: d => {
    const it = cur().items[d.i], s = it.sets[d.j]; audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (s.d) { s.d = 0; UI.open = +d.i; saveCur(); return render(true); }
    const row = k => { const e = $(`#s${d.i}-${d.j}${k}`); return num(e.value) ?? num(e.placeholder); }; s.k = row('k'); s.r = row('r');
    if (exercise(it.x).metric === 'kg' && !s.k) { $(`#s${d.i}-${d.j}k`).focus(); return toast('Vul eerst je gewicht in'); }
    s.d = 1; const live = cur().st === 'active' && cur().date === today(), ready = itemDone(it); if (live && it.rest && !cur().items.every(itemDone)) startRest(it.rest);
    saveCur(); if (ready) nextItem(); else render(true);
  },
  'all-sets': d => { const it = cur().items[d.i], sg = suggest(it.x, it, cur().date), j0 = it.sets.findIndex(t => !t.d), rd = k => num($(`#s${d.i}-${j0}${k}`).value) ?? num($(`#s${d.i}-${j0}${k}`).placeholder), k = rd('k'), r = rd('r'); if (exercise(it.x).metric === 'kg' && !k) return toast('Vul eerst je gewicht in'); it.sets.forEach(t => { if (!t.d) Object.assign(t, { k: t.k ?? k, r: t.r ?? r, d: 1 }); }); saveCur(); nextItem(); },
  'tick-item': d => { const it = cur().items[d.i]; if (it.d) { it.d = 0; UI.open = +d.i; saveCur(); return render(true); } if (it.t0) { it.min = Math.max(.1, Math.round((Date.now() - it.t0) / 6000) / 10); it.t0 = null; } if (!it.min) { $('#m' + d.i).focus(); return toast('Vul eerst je tijd in'); } it.d = 1; saveCur(); nextItem(); },

  'run-menu': () => sheet('Hardlopen', `<div class="list">${canGPS() ? `<button data-a="run-start"><span class="ico">${icon('map-pin')}</span><span class="g"><strong>Start met GPS</strong><br><span class="mut">FORGE meet je route, afstand en tempo</span></span>${icon('chevron-right', 18)}</button>` : ''}<button data-a="run-file"><span class="ico">${icon('route')}</span><span class="g"><strong>Route toevoegen</strong><br><span class="mut">Uit Polar, Garmin of Strava</span></span>${icon('chevron-right', 18)}</button><button data-a="adhoc-go" data-k="run" data-v="${today()}"><span class="ico">${icon('pencil')}</span><span class="g"><strong>Zelf invullen</strong><br><span class="mut">Tijd en afstand</span></span>${icon('chevron-right', 18)}</button></div>${canGPS() ? '' : '<p class="mut">Zelf opnemen met GPS kan alleen in de telefoonversie van FORGE. Claude.ai geeft deze app geen toegang tot je locatie.</p>'}`),
  'run-start': d => { if (Store.demo) return toast('Stop eerst de demo'); closeSheet(); if (Rec.st) return go('run'); Rec.begin(d.i === undefined ? null : UI.cur, d.i === undefined ? null : +d.i); },
  'run-go': () => Rec.resume(), 'run-pause': () => Rec.pause(), 'run-stop': () => Rec.stop(), 'run-back': () => { if (Rec.st && !Rec.ms()) { Rec.mute(); Rec.st = null; Rec.save(); } const w = Rec.st?.sid && Store.data[Rec.st.sid]; if (w) UI.cur = Rec.st.sid; go(w ? 'workout' : 'today'); },
  'run-file': d => { runFor = d.i === undefined ? null : { sid: UI.cur, i: +d.i }; sheet('Route toevoegen', `<ol class="how help"><li><strong>1</strong><span>Open flow.polar.com in je browser en kies je loop.</span></li><li><strong>2</strong><span>Kies Exporteer sessie en daarna GPX of TCX.</span></li><li><strong>3</strong><span>Kies dat bestand hieronder. FORGE vult afstand, tijd en tempo in.</span></li></ol><p class="mut">Ook een GPX of TCX van Garmin of Strava werkt.</p><button class="btn pri wide" data-a="pick-route">${icon('file-up', 18)} Bestand kiezen</button><p class="err" id="ferr"></p>`); },
  'pick-route': () => $('#gpxfile').click(), route: d => routeSheet(d.v),
  'map-on': d => { saveProfile({ map: true }); routeSheet(d.v); }, gpx: d => { const r = Store.data[d.v]; saveFile(`forge-loop-${r.date}.gpx`, Track.gpx(r)); },
  'del-route': d => ask('Route verwijderen?', 'De route verdwijnt. Je tijd en afstand blijven bij je training staan. Dit kun je niet terugdraaien.', 'Verwijderen', () => { sessions().forEach(s => { const x = Store.data[s.id], i = x.items.find(q => q.route === d.v); if (i) { delete i.route; Store.put(s.id, x); } }); Store.del(d.v); render(true); }),
  'add-set': d => { const s = cur().items[d.i].sets; s.push({ k: s.at(-1)?.k ?? null, r: null, p: null, d: 0 }); saveCur(); render(true); },
  'del-set': d => { const s = cur().items[d.i].sets, rm = () => { s.pop(); saveCur(); render(true); }; s.at(-1).d ? ask('Set verwijderen?', 'Deze set was al afgevinkt.', 'Verwijderen', rm) : rm(); },
  'item-menu': d => { const i = +d.i, it = cur().items[i], n = cur().items.length; sheet(esc(exercise(it.x).name), `<div class="grid2"><button class="btn" data-a="shift" data-i="${i}" data-v="-1" ${i ? '' : 'disabled'}>${icon('arrow-up', 18)} Omhoog</button><button class="btn" data-a="shift" data-i="${i}" data-v="1" ${i < n - 1 ? '' : 'disabled'}>${icon('arrow-down', 18)} Omlaag</button></div>${it.sets ? `<div class="grid2">${field('i-reps', 'Doelherhalingen', it.reps, 'maxlength="12"')}${field('i-rest', 'Rust (sec)', it.rest)}</div>` : ''}${field('i-note', 'Notitie', it.note || '', 'maxlength="140"')}<button class="btn pri wide" data-a="save-item" data-i="${i}">Opslaan</button><button class="btn wide" data-a="swap-ex" data-i="${i}">${icon('arrow-left-right', 18)} Vervang oefening</button><button class="btn wide bad" data-a="del-item" data-i="${i}">${icon('trash-2', 18)} Verwijder uit training</button>`); },
  shift: d => { const l = cur().items, i = +d.i, j = i + +d.v;[l[i], l[j]] = [l[j], l[i]]; UI.open = j; saveCur(); closeSheet(); render(true); },
  'save-item': d => { const it = cur().items[d.i]; if (it.sets) { it.reps = $('#i-reps').value.trim() || it.reps; it.rest = Math.min(900, num($('#i-rest').value) ?? it.rest); } it.note = $('#i-note').value.trim(); saveCur(); closeSheet(); render(true); },
  'del-item': d => { const gone = cur().items[d.i]; ask('Oefening verwijderen?', `${esc(exercise(gone.x).name)} en de ingevulde sets verdwijnen uit deze training.`, 'Verwijderen', () => { dropRoutes(cur().items.splice(+d.i, 1)); UI.open = null; saveCur(); render(true); }); },
  'swap-ex': d => { pickMode = +d.i; pickSheet(); }, 'add-ex': () => { pickMode = null; pickSheet(); },
  'pick-ex': d => { const n = blankItem(d.v), l = cur().items; if (pickMode === null) l.push(n); else { const o = l[pickMode]; dropRoutes([o]); if (n.sets && o.sets) { n.reps = o.reps; n.rest = o.rest; n.rpe = o.rpe; n.sets = o.sets.map(() => ({ k: null, r: null, p: null, d: 0 })); } l[pickMode] = n; } UI.open = pickMode === null ? l.length - 1 : pickMode; saveCur(); closeSheet(); render(true); toast(pickMode === null ? 'Oefening toegevoegd' : 'Oefening vervangen'); },
  finish: () => {
    const s = cur(); s.items.forEach(i => { if (!i.sets && i.min) i.d = 1; });
    const any = s.items.some(i => i.sets ? i.sets.some(t => t.d) : i.d); if (!any) return toast('Vink eerst minstens één onderdeel af');
    const open = sum(s.items.map(i => i.sets ? i.sets.filter(t => !t.d).length : i.d ? 0 : 1)), live = s.st === 'active' && s.date === today(), dur = s.dur ?? (live ? Math.max(1, Math.round((Date.now() - s.t0) / 6e4)) : '');
    sheet('Training afronden', `${open ? `<p class="mut">${open} ${open === 1 ? 'set of onderdeel is' : 'sets of onderdelen zijn'} niet afgevinkt en ${open === 1 ? 'telt' : 'tellen'} niet mee.</p>` : ''}${field('f-dur', 'Duur (minuten)', dur)}<div><p class="mut" style="margin-bottom:8px">Hoe zwaar was de hele training?</p><div class="seg" id="f-rpe" style="margin:0;padding:0">${[4, 5, 6, 7, 8, 9, 10].map(v => `<button data-a="f-rpe" data-v="${v}" aria-pressed="${s.rpe === v}">${v}</button>`).join('')}</div><p class="mut" style="margin-top:8px">5 is makkelijk, 8 is zwaar, 10 is alles gegeven.</p></div><button class="btn pri wide" data-a="finish-go">Opslaan</button>`);
  },
  'f-rpe': (d, el) => document.querySelectorAll('#f-rpe button').forEach(b => b.setAttribute('aria-pressed', b === el)),
  'finish-go': () => {
    const s = cur(); s.dur = num($('#f-dur').value) ? Math.round(num($('#f-dur').value)) : null; s.rpe = +$('#f-rpe [aria-pressed=true]')?.dataset.v || null; s.st = 'done'; restEnd = 0; $('#rest').hidden = true; saveCur();
    const prs = records().filter(r => r.sid === UI.cur); UI.sel = s.date; UI.week = monday(s.date); UI.open = null; go('training');
    setTimeout(() => sheet('Training opgeslagen', `<p>${sessionStats(s)}</p>${prs.length ? `<div class="list">${prs.map(prRow).join('')}</div>` : ''}<p class="mut">${s.rpe >= 9 ? 'Dat was heel zwaar. Slaap goed en houd je volgende training rustig.' : 'Vul je eten nog aan en slaap goed.'}</p><button class="btn pri wide" data-a="close">Klaar</button>`), 60);
  },
  'del-session': () => ask('Training verwijderen?', 'Alles wat je bij deze training hebt ingevuld verdwijnt. Dit kun je niet terugdraaien.', 'Verwijderen', () => { dropRoutes(cur().items); Store.del(UI.cur); UI.cur = null; restEnd = 0; $('#rest').hidden = true; go('training'); }),
  'rest-15': () => { restEnd -= 15e3; tickRest(); }, 'rest+15': () => { restEnd += 15e3; restLen += 15; tickRest(); }, 'rest-x': () => { restEnd = 0; $('#rest').hidden = true; },

  ready: d => { const r = { ...(day(today()).r || {}) }; r[d.k] = r[d.k] === +d.v ? null : +d.v; saveDay(today(), { r }); render(true); A.check(); },
  weight: d => { const dt = d.v || today(); sheet('Gewicht', `<div class="grid2">${field('w-v', 'Gewicht (kg)', fmt(day(dt).w || ''), 'inputmode="decimal" placeholder="' + fmt(currentWeight()) + '"')}<label class="f">Datum<input id="w-d" type="date" value="${dt}" max="${today()}"></label></div><p class="mut">Weeg je het liefst ’s ochtends, voor het ontbijt.</p><p class="err" id="ferr"></p><button class="btn pri wide" data-a="save-weight">Opslaan</button>${day(dt).w ? `<button class="btn wide bad" data-a="del-weight" data-v="${dt}">Meting verwijderen</button>` : ''}`); $('#w-v').focus(); },
  'save-weight': () => { const v = num($('#w-v').value), d = $('#w-d').value; if (!v || v < 30 || v > 300) return $('#ferr').textContent = 'Vul een gewicht tussen 30 en 300 kg in.'; if (!d || d > today()) return $('#ferr').textContent = 'Kies vandaag of een eerdere dag.'; saveDay(d, { w: v }); closeSheet(); render(true); toast('Gewicht opgeslagen'); },
  'del-weight': d => { saveDay(d.v, { w: null }); closeSheet(); render(true); },

  fday: d => { const n = addDays(UI.food, +d.v); if (n <= today()) { UI.food = n; render(true); } },
  'add-food': d => { F.edit = null; foodSheet(+d.v); }, 'pick-food': d => { const f = allFoods().find(x => x.n === d.v); gramSheet(f, lastGram(f)); },
  'add-food-now': d => { const f = allFoods().find(x => x.n === d.v), dt = UI.food; saveDay(dt, { foods: [...day(dt).foods, portion(f, lastGram(f), F.meal)] }); render(true); toast(`${f.n} toegevoegd`, () => { const l = [...day(dt).foods]; l.pop(); saveDay(dt, { foods: l }); }); },
  'add-now': () => { UI.food = today(); F.edit = null; foodSheet(mealNow()); },
  same: d => { const m = +d.v, dt = UI.food, old = day(dt).foods, l = lastMeal(m, dt); saveDay(dt, { foods: [...old, ...l.foods.filter(f => f.m === m).map(f => ({ ...f }))] }); render(true); toast(`${MEALS[m]} overgenomen`, () => saveDay(dt, { foods: old })); },
  undo: () => { const f = undoFn; undoFn = null; toastEl.classList.remove('on'); if (f) { f(); render(true); } },
  'edit-food': d => { const e = day(UI.food).foods[d.v]; F.meal = e.m; if (!e.g) return quickSheet(e, +d.v); const q = 100 / e.g; gramSheet({ n: e.n, k: e.k * q, p: e.p * q, c: e.c * q, f: e.f * q, g: e.g, v: e.v }, e.g, +d.v); },
  'set-g': d => { $('#grams').value = d.v; gramOut(); },
  'save-food': () => { const g = num($('#grams').value); if (!g || g > 5000) return $('#ferr').textContent = 'Vul een hoeveelheid tussen 1 en 5000 gram in.'; putFood(portion(F.pick, g, +$('#fmeal').value)); },
  'del-food': () => { const dt = UI.food, old = day(dt).foods, l = [...old]; l.splice(F.edit, 1); saveDay(dt, { foods: l }); closeSheet(); render(true); toast('Verwijderd', () => saveDay(dt, { foods: old })); },
  'quick-food': () => quickSheet(null), 'save-quick': () => { const k = num($('#q-k').value); if (!k || k > 10000) return $('#ferr').textContent = 'Vul het aantal kcal in.'; putFood({ m: F.meal, n: $('#q-n').value.trim() || 'Snelle invoer', g: 0, k, p: num($('#q-p').value) || 0, c: num($('#q-c').value) || 0, f: num($('#q-f').value) || 0, v: 0 }); },
  'new-food': () => sheet('Eigen product', `${field('n-n', 'Naam', $('#fq')?.value || '', 'maxlength="60"')}<p class="mut">Waarden per 100 gram</p><div class="grid2">${field('n-k', 'Kcal')}${field('n-p', 'Eiwit (g)')}${field('n-c', 'Koolhydraten (g)')}${field('n-f', 'Vet (g)')}</div>${field('n-g', 'Gebruikelijke portie (gram)', '100')}<label class="row"><input type="checkbox" id="n-v" checked> Overgenomen van het etiket</label><p class="err" id="ferr"></p><button class="btn pri wide" data-a="save-new-food">Opslaan en kiezen</button>`),
  'save-new-food': () => { const n = $('#n-n').value.trim(), k = num($('#n-k').value); if (!n) return $('#ferr').textContent = 'Geef je product een naam.'; if (k === null || k > 900) return $('#ferr').textContent = 'Kcal per 100 gram ligt tussen 0 en 900.'; if (allFoods().some(f => f.n.toLowerCase() === n.toLowerCase())) return $('#ferr').textContent = 'Er is al een product met deze naam.'; const f = { n, k, p: num($('#n-p').value) || 0, c: num($('#n-c').value) || 0, f: num($('#n-f').value) || 0, g: num($('#n-g').value) || 100, v: $('#n-v').checked ? 1 : 0 }; Store.put(newId('c'), f); F.edit = null; gramSheet(f, f.g); },
  menu: () => { saveDay(UI.food, { foods: MENU.map(([m, n, g]) => portion(FOODS.find(f => f.n === n), g, m)) }); render(true); toast('Menu toegevoegd. Pas aan wat je echt at.'); },
  'copy-day': () => { const p = byPrefix('d_').filter(x => x.id < 'd_' + UI.food && x.foods?.length).sort((a, b) => a.id < b.id ? 1 : -1)[0]; if (!p) return toast('Er is nog geen eerdere dag ingevuld'); saveDay(UI.food, { foods: p.foods.map(f => ({ ...f })) }); render(true); toast('Gekopieerd van ' + dateTxt(p.id.slice(2))); },

  prog: d => { UI.prog = d.v; render(true); }, range: d => { UI.range = +d.v; render(true); }, group: d => { UI.group = d.v; render(true); }, ex: d => exSheet(d.v),
  'new-ex': () => sheet('Eigen oefening', `${field('x-n', 'Naam', '', 'maxlength="50"')}<label class="f">Groep<select id="x-g">${GROUPS.map(g => `<option>${g}</option>`).join('')}</select></label><label class="f">Wat houd je bij?<select id="x-m"><option value="kg">Gewicht en herhalingen</option><option value="bw">Herhalingen, eigen gewicht</option><option value="carry">Gewicht en meters</option><option value="time">Seconden</option><option value="cardio">Tijd en kilometers</option></select></label>${field('x-c', 'Aandachtspunt (optioneel)', '', 'maxlength="200"')}<p class="err" id="ferr"></p><button class="btn pri wide" data-a="save-ex">Opslaan</button>`),
  'save-ex': () => { const n = $('#x-n').value.trim(); if (!n) return $('#ferr').textContent = 'Geef je oefening een naam.'; const m = $('#x-m').value; Store.put(newId('x'), { name: n, group: $('#x-g').value, metric: m, unit: m === 'cardio' ? 'km' : '', step: 2.5, cue: $('#x-c').value.trim(), alt: [] }); closeSheet(); render(true); toast('Oefening toegevoegd'); },
  'del-ex': d => ask('Oefening verwijderen?', 'Je oude trainingen blijven staan, maar zonder de naam van deze oefening.', 'Verwijderen', () => { Store.del(d.v); render(true); }),

  export: () => { const docs = { ...Store.data }; if (!Store.demo) docs.profile = profile(); saveFile(`forge-backup-${today()}.json`, JSON.stringify({ app: 'forge', v: 1, docs })); },
  import: () => { if (Store.demo) return toast('Stop eerst de demo'); $('#file').click(); }
};
document.addEventListener('click', e => { if (e.target.id === 'sheet') return closeSheet(); const b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset, b); });

// ---- typing: saved straight away, without redrawing the field
const I = {
  set: (d, v) => { cur().items[d.i].sets[d.j][d.k] = num(v); saveCur(); }, item: (d, v) => { cur().items[d.i][d.k] = num(v); saveCur(); }, scrub: (d, v) => scrub(+v), note: (d, v) => { cur().note = v; saveCur(); },
  exq: (d, v) => { UI.q = v; $('#exlist').innerHTML = exList('ex', v, UI.group); Figure.fillThumbs(); }, pq: (d, v) => { $('#plist').innerHTML = exList('pick-ex', v); Figure.fillThumbs(); }, fq: (d, v) => { $('#flist').innerHTML = foodList(v); }, grams: gramOut
};
document.addEventListener('input', e => { const d = e.target.dataset; if (d.in) I[d.in](d, e.target.value); });
const LIMITS = { age: [14, 100], height: [120, 230], weight: [30, 300], act: [1.2, 2.2], deficit: [0, 1000], protein: [.8, 3], fat: [.5, 2], kcal: [1500, 6000] };
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.ch === 'lift') { UI.lift = t.value; render(true); }
  if (d.ch === 'newtype') { Store.put('p_' + d.k, { type: t.value }); closeSheet(); render(true); toast('Dag aangepast'); }
  if (d.ch === 'sound') saveProfile({ sound: t.checked });
  if (d.ch === 'map') saveProfile({ map: t.checked });
  if (t.id === 'gpxfile' && t.files[0]) { const f = t.files[0]; if (Store.demo) { t.value = ''; return toast('Stop eerst de demo'); } f.text().then(x => { t.value = ''; const id = attachRun(Track.parse(x), runFor?.sid, runFor?.i); render(true); routeSheet(id); }).catch(e => { t.value = ''; const m = typeof e === 'string' ? e : 'Dit bestand kon niet worden gelezen.'; if ($('#ferr')) $('#ferr').textContent = m; else toast(m); }); }
  if (d.ch === 'week') { const w = [...profile().week]; w[d.k] = t.value; saveProfile({ week: w }); toast(w.includes('rest') ? 'Vaste week aangepast' : 'Let op: je week heeft geen rustdag'); }
  if (d.ch === 'prof') {
    const k = d.k; let v = t.value;
    if (k === 'start') { if (!v) return render(true); if (dow(v)) { v = monday(v); toast('Je plan begint altijd op maandag: ' + dateTxt(v)); } else toast('Opgeslagen'); }
    else if (k === 'name') v = v.trim();
    else if (k !== 'sex') { v = k === 'kcal' && !v.trim() ? null : num(v); const [a, b] = LIMITS[k]; if (v === null ? k !== 'kcal' : v < a || v > b) { toast(`Kies een waarde tussen ${fmt(a)} en ${fmt(b)}`); return render(true); } }
    saveProfile({ [k]: v }); render(true);
  }
  if (t.id === 'file' && t.files[0]) t.files[0].text().then(x => {
    const j = JSON.parse(x), ok = j.app === 'forge' && j.docs && typeof j.docs === 'object' ? Object.entries(j.docs).filter(([k, v]) => /^(profile$|s_|d_|p_|x_|c_|r_)[\w-]*$/.test(k) && v && typeof v === 'object' && !Array.isArray(v)) : []; t.value = '';
    if (!ok.length) return toast('Dit is geen FORGE-back-up'); ask('Back-up terugzetten?', `${ok.length} onderdelen worden teruggezet. Dagen en trainingen die in de back-up staan, vervangen wat er nu staat.`, 'Terugzetten', () => { ok.forEach(([k, v]) => Store.put(k, v)); render(); toast('Back-up teruggezet'); });
  }).catch(() => toast('Dit bestand kon niet worden gelezen'));
});

let rw; new ResizeObserver(() => { cancelAnimationFrame(rw); rw = requestAnimationFrame(() => { drawCharts(); drawMaps(); }); }).observe($('#main'));
addEventListener('hashchange', route);
let seen = today(); document.addEventListener('visibilitychange', () => { if (!document.hidden && seen !== today()) { seen = today(); UI.food = UI.sel = seen; UI.week = monday(seen); render(true); } });
let first = true;
Store.listeners.push(() => { if (first) { first = false; return route(); } if (Store.demo) return; const f = document.activeElement; if (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName) || $('#sheet').open) return; render(true); });
const slow = setTimeout(() => { if (Store.mode === 'loading') $('#main').innerHTML = '<p class="load">Dit duurt langer dan normaal. Controleer je verbinding; FORGE blijft het proberen.</p>'; }, 10000);
Rec.load(); route(); Store.init().catch(() => { Store.mode = 'failed'; render(); });
