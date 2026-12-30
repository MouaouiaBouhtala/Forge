// Routes: reading GPX/TCX files, distance and pace, the map drawing and the live GPS recorder.
// Stored as r_* : { date, t0, min, dist, up, hr, line, sp: [seconds per km], rest: {d, s}, src }
// line holds latitude, longitude and moving seconds as compact encoded steps.
const STANDALONE = !!window.FORGE_STANDALONE;
/** Live GPS only works in the phone version: claude.ai blocks location inside its page frame. */
const canGPS = () => STANDALONE && 'geolocation' in navigator && window.isSecureContext;

const Track = {
  hav(a, b) { const r = Math.PI / 180, x = Math.sin((b.la - a.la) * r / 2) ** 2 + Math.cos(a.la * r) * Math.cos(b.la * r) * Math.sin((b.lo - a.lo) * r / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(x))); },
  enc(pts) { let o = '', p = [0, 0, 0]; for (const q of pts) [Math.round(q.la * 1e5), Math.round(q.lo * 1e5), Math.round(q.s)].forEach((v, i) => { let d = v - p[i]; p[i] = v; d = d < 0 ? -2 * d - 1 : 2 * d; while (d >= 32) { o += String.fromCharCode(d % 32 + 32 + 63); d = Math.floor(d / 32); } o += String.fromCharCode(d + 63); }); return o; },
  dec(t) { const v = []; let n = 0, m = 1; for (const c of t || '') { const b = c.charCodeAt(0) - 63; n += (b % 32) * m; if (b >= 32) m *= 32; else { v.push(n % 2 ? -(n + 1) / 2 : n / 2); n = 0; m = 1; } } const out = [], p = [0, 0, 0]; for (let i = 0; i + 2 < v.length; i += 3) { p[0] += v[i]; p[1] += v[i + 1]; p[2] += v[i + 2]; out.push({ la: p[0] / 1e5, lo: p[1] / 1e5, s: p[2] }); } return out; },
  /** Distance (m), moving seconds and climb from segments of raw points. Small GPS jitter, jumps and stops are left out. */
  measure(segs) {
    let d = 0, s = 0, up = 0, e0 = null; const pts = [], hs = [];
    for (const g of segs) {
      let a = null;
      for (const p of g) {
        if (p.h) hs.push(p.h);
        if (!a) { a = p; pts.push({ la: p.la, lo: p.lo, s, d }); if (e0 === null && p.e !== null) e0 = p.e; continue; }
        const m = Track.hav(a, p), dt = p.t && a.t ? p.t - a.t : 0;
        if (m < Math.max(4, (p.acc || 0) * .4)) continue;
        if (dt > 0 && m / dt > 12) continue;
        d += m; if (!(dt > 20 && m / dt < .35)) s += dt;
        if (p.e !== null && p.e !== undefined) { if (e0 === null) e0 = p.e; else if (Math.abs(p.e - e0) >= 3) { if (p.e > e0) up += p.e - e0; e0 = p.e; } }
        a = p; pts.push({ la: p.la, lo: p.lo, s, d });
      }
    }
    return { d, s, up, pts, hr: hs.length ? Math.round(avg(hs)) : null };
  },
  splits(pts, scale = 1) { const sp = []; let k = 1, last = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], da = a.d * scale, db = b.d * scale; while (db >= k * 1000 && db > da) { const t = a.s + (b.s - a.s) * (k * 1000 - da) / (db - da); sp.push(Math.round(t - last)); last = t; k++; } } const z = pts.at(-1), r = z ? z.d * scale - (k - 1) * 1000 : 0; return { sp, rest: r > 50 ? { d: Math.round(r), s: Math.round(z.s - last) } : null }; },
  /** Fewer points with the same shape (Ramer-Douglas-Peucker), at most `max`. */
  simplify(pts, max = 400) {
    const c = Math.cos((pts[0]?.la || 0) * Math.PI / 180), P = pts.map(p => [p.lo * c * 111320, p.la * 111320]); let eps = 2, out = pts;
    while (out.length > max || eps === 2) {
      const keep = new Uint8Array(pts.length), st = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = 1;
      while (st.length) { const [i, j] = st.pop(); let far = 0, at = -1; const [ax, ay] = P[i], dx = P[j][0] - ax, dy = P[j][1] - ay, l = dx * dx + dy * dy; for (let q = i + 1; q < j; q++) { const u = l ? clamp(((P[q][0] - ax) * dx + (P[q][1] - ay) * dy) / l, 0, 1) : 0, h = Math.hypot(P[q][0] - ax - u * dx, P[q][1] - ay - u * dy); if (h > far) { far = h; at = q; } } if (at > 0 && (far > eps || pts[j].d - pts[i].d > 250)) { keep[at] = 1; st.push([i, at], [at, j]); } }
      out = pts.filter((_, i) => keep[i]); eps *= 1.6; if (eps > 500) break;
    }
    return out;
  },
  /** Raw segments to a stored route. Totals from the watch win over our own calculation. */
  build(segs, src, tot = {}) {
    const m = Track.measure(segs), dist = tot.dist || m.d, sec = tot.sec || m.s, f = segs.flat(), t0 = f.find(p => p.t)?.t;
    if (m.pts.length < 2 || m.d < 30) return null;
    const { sp, rest } = m.s ? Track.splits(m.pts, dist / m.d) : { sp: [], rest: null };
    return { date: t0 ? iso(new Date(t0 * 1000)) : today(), t0: t0 ? Math.round(t0 * 1000) : null, min: sec ? Math.round(sec / 60 * 100) / 100 : null, dist: Math.round(dist) / 1000, up: Math.round(m.up), hr: m.hr, line: Track.enc(Track.simplify(m.pts)), sp, rest, src };
  },
  /** GPX or TCX text to a stored route. Throws a message that can be shown. */
  parse(txt) {
    const x = new DOMParser().parseFromString(txt, 'text/xml'), q = (n, t) => [...n.getElementsByTagNameNS('*', t)], v = (n, t) => { const e = q(n, t)[0], f = e ? parseFloat(e.textContent) : NaN; return Number.isFinite(f) ? f : null; }, tm = n => { const t = Date.parse(q(n, 'time')[0]?.textContent || q(n, 'Time')[0]?.textContent || ''); return t ? t / 1000 : null; };
    if (q(x, 'parsererror').length) throw 'Dit bestand is beschadigd of geen GPX of TCX.';
    const ok = p => Number.isFinite(p.la) && Number.isFinite(p.lo) && Math.abs(p.la) <= 85 && Math.abs(p.lo) <= 180 && (p.la || p.lo);
    let segs = q(x, 'trkseg').map(s => q(s, 'trkpt').map(p => ({ la: parseFloat(p.getAttribute('lat')), lo: parseFloat(p.getAttribute('lon')), e: v(p, 'ele'), t: tm(p), h: v(p, 'hr') }))), tot = {};
    if (!segs.length) {
      segs = q(x, 'Track').map(s => q(s, 'Trackpoint').map(p => { const h = q(p, 'HeartRateBpm')[0]; return { la: v(p, 'LatitudeDegrees') ?? NaN, lo: v(p, 'LongitudeDegrees') ?? NaN, e: v(p, 'AltitudeMeters'), t: tm(p), h: h ? v(h, 'Value') : null }; }));
      const own = (l, n) => parseFloat([...l.children].find(c => c.localName === n)?.textContent) || 0, laps = q(x, 'Lap'); tot = { sec: sum(laps.map(l => own(l, 'TotalTimeSeconds'))), dist: sum(laps.map(l => own(l, 'DistanceMeters'))) };
      // laps follow each other without a break, so the line continues
      if (segs.length > 1) segs = [segs.flat()];
    }
    segs = segs.map(s => s.filter(ok)).filter(s => s.length);
    const r = segs.length ? Track.build(segs, 'bestand', tot) : null;
    if (!r) throw 'In dit bestand staat geen route. Kies een training die buiten met GPS is opgenomen.';
    return r;
  },
  gpx(r) { return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="FORGE" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Hardlopen ${r.date}</name><trkseg>${Track.dec(r.line).map(p => `<trkpt lat="${p.la}" lon="${p.lo}">${r.t0 ? `<time>${new Date(r.t0 + p.s * 1000).toISOString()}</time>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`; }
};

// ---- drawing the route. The map underneath is only loaded in the phone version, and only after you switch it on.
const mapOn = () => STANDALONE && !!profile().map;
const mapBox = (id, h, attr = '') => `<div class="map" data-map="${esc(id)}" style="height:${h}px" ${attr}></div>`;
const merc = p => { const s = Math.sin(p.la * Math.PI / 180); return [(p.lo + 180) / 360 * 256, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256]; };
function drawMap(el, pts, o = {}) {
  const W = el.clientWidth, H = el.clientHeight; if (!W || !H || !pts.length) return null;
  const m = pts.map(merc), xs = m.map(p => p[0]), ys = m.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = o.mini ? 7 : 30;
  const k = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1e-9), (H - 2 * pad) / Math.max(y1 - y0, 1e-9), 2 ** 17), ox = W / 2 - (x0 + x1) / 2 * k, oy = H / 2 - (y0 + y1) / 2 * k, P = m.map(p => [p[0] * k + ox, p[1] * k + oy]);
  let tiles = '';
  if (o.tiles) { const z = clamp(Math.ceil(Math.log2(k)), 1, 18), n = 2 ** z, s = 256 * k / n; for (let tx = Math.floor(-ox / s); tx * s + ox < W; tx++) for (let ty = Math.floor(-oy / s); ty * s + oy < H; ty++) if (ty >= 0 && ty < n) tiles += `<img alt="" referrerpolicy="origin" src="https://tile.openstreetmap.org/${z}/${(tx % n + n) % n}/${ty}.png" style="left:${tx * s + ox}px;top:${ty * s + oy}px;width:${s + .5}px;height:${s + .5}px">`; }
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Track.hav(pts[i - 1], pts[i]));
  const all = d.at(-1) || 1, dur = pts.at(-1).s, path = a => 'M' + a.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), wide = o.mini ? 2.5 : 5;
  let g = o.mini ? '' : `<path d="${path(P)}" stroke="var(--obsidian)" stroke-width="10"/>`;
  if (o.mini || !dur) g += `<path d="${path(P)}" stroke="var(--lime)" stroke-width="${wide}"/>`;
  else { // green shade shows pace over about 120 m, compared with the average of this run
    const mean = all / dur; let i = 0, last = null, run = [P[0]];
    const kind = i => { let a = i, b = i + 1; while (a > 0 && d[i] - d[a] < 60) a--; while (b < pts.length - 1 && d[b] - d[i] < 60) b++; const v = (d[b] - d[a]) / Math.max(1, pts[b].s - pts[a].s); return v >= mean * 1.0 ? 'var(--lime)' : v >= mean * .8 ? '#8CAB57' : '#7A857B'; };
    const flush = () => { if (run.length > 1) g += `<path d="${path(run)}" stroke="${last}" stroke-width="${wide}"/>`; };
    for (; i < P.length - 1; i++) { const c = kind(i); if (c !== last) { flush(); run = [P[i]]; last = c; } run.push(P[i + 1]); } flush();
  }
  let marks = '';
  if (!o.mini) {
    const km = (o.dist || all / 1000), step = km > 25 ? 10 : km > 12 ? 5 : km > 6 ? 2 : 1;
    for (let q = step, i = 1; q < km; q += step) { const at = q / km * all; while (i < d.length - 1 && d[i] < at) i++; const u = (at - d[i - 1]) / Math.max(1e-6, d[i] - d[i - 1]), x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, y = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u; marks += `<circle cx="${x}" cy="${y}" r="10" fill="var(--obsidian)" stroke="var(--border)"/><text x="${x}" y="${y + 4}" text-anchor="middle">${q}</text>`; }
    marks += `<circle cx="${P[0][0]}" cy="${P[0][1]}" r="7" fill="var(--obsidian)" stroke="var(--chalk)" stroke-width="3"/><circle class="here" cx="${P.at(-1)[0]}" cy="${P.at(-1)[1]}" r="8" fill="var(--chalk)" stroke="var(--obsidian)" stroke-width="3"/>`;
    const mpp = 40075016 * Math.cos(pts[0].la * Math.PI / 180) / 256 / k, max = mpp * W * .3, e = 10 ** Math.floor(Math.log10(max)), len = [5, 2, 1].map(q => q * e).find(q => q <= max), px = len / mpp;
    marks += `<path d="M12 ${H - 16}v5h${px}v-5" stroke="var(--chalk)" stroke-width="2"/><text x="12" y="${H - 22}">${len >= 1000 ? len / 1000 + ' km' : len + ' m'}</text>`;
  }
  el.innerHTML = `<div class="tiles">${tiles}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Route van ${fmt(o.dist || all / 1000, 2)} kilometer" fill="none" stroke-linejoin="round" stroke-linecap="round">${g}${marks}</svg>${tiles ? '<a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' : ''}`;
  return { P, d, all, pts };
}
let mapNow = null;
function drawMaps() {
  document.querySelectorAll('.map[data-map]').forEach(el => { const r = Store.data[el.dataset.map]; if (!r || !el.clientWidth || el.dataset.w == el.clientWidth) return; el.dataset.w = el.clientWidth; const mini = 'mini' in el.dataset, res = drawMap(el, Track.dec(r.line), { mini, dist: r.dist, tiles: !mini && mapOn() }); if (el.id === 'bigmap') mapNow = res; });
}
const routes = () => byPrefix('r_').sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t0 || 0) - (a.t0 || 0));
const clockTxt = s => { s = Math.round(s); const h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
const routeRow = r => `<button data-a="route" data-v="${r.id}"><span class="map mini" data-mini data-map="${r.id}"></span><span class="g"><strong>${fmt(r.dist, 2)} km</strong><br><span class="mut">${niceDate(r.date)}</span></span><span class="mut n" style="text-align:right">${r.min ? `${clockTxt(r.min * 60)}<br>${pace(r.min / r.dist)} /km` : ''}</span></button>`;

function routeSheet(id) {
  const r = Store.data[id]; if (!r) return toast('Deze route bestaat niet meer');
  const bars = [...(r.sp || []).map((s, i) => [i + 1 + '', s, s]), ...(r.rest ? [[fmt(r.rest.d / 1000, 2), r.rest.s / r.rest.d * 1000, r.rest.s]] : [])], v = bars.map(b => 1 / b[1]), hi = Math.max(...v), best = r.sp?.length > 1 ? Math.min(...r.sp) : 0;
  sheet(niceDate(r.date), `${mapBox(id, 320, 'id="bigmap"')}
  ${r.min ? `<div><input type="range" id="scrub" data-in="scrub" min="0" max="1000" value="1000" aria-label="Loop je route na"><p id="scrubtxt" class="mut n" style="font-weight:500">Schuif om je route na te lopen</p></div>` : ''}
  <div class="stats">${[['Afstand', fmt(r.dist, 2), 'km'], ['Tijd', r.min ? clockTxt(r.min * 60) : '–', ''], ['Tempo', r.min ? pace(r.min / r.dist) : '–', '/km'], ...(r.up ? [['Geklommen', r.up, 'm']] : []), ...(r.hr ? [['Hartslag', r.hr, 'gem.']] : [])].map(([n, a, u]) => `<div><p class="mut">${n}</p><p class="n mid">${a}<small>${u}</small></p></div>`).join('')}</div>
  ${bars.length ? `<div><h3>Per kilometer</h3><div class="splits">${bars.map(([n, s], i) => `<div><span class="n">${n}</span><span class="b"><i style="width:${Math.max(8, v[i] / hi * 100)}%"></i></span><span class="n">${pace(s / 60)}${best && r.sp[i] === best ? ' <span class="lime">snelst</span>' : ''}</span></div>`).join('')}</div></div>` : ''}
  <p class="mut">Felgroen is sneller dan je gemiddelde, donkergroen langzamer en grijs veel langzamer.</p>
  ${STANDALONE && !profile().map ? `<button class="btn wide" data-a="map-on" data-v="${id}">${icon('map', 18)} Echte kaart tonen</button><p class="mut">De kaart komt van OpenStreetMap. Die ziet dan welk gebied je bekijkt.</p>` : ''}
  <div class="${STANDALONE ? 'grid2' : ''}">${STANDALONE ? `<button class="btn" data-a="gpx" data-v="${id}">${icon('download', 18)} GPX</button>` : ''}<button class="btn wide bad" data-a="del-route" data-v="${id}">${icon('trash-2', 18)} Verwijderen</button></div>`);
  drawMaps();
}
function scrub(v) {
  const M = mapNow, r = Store.data[$('#bigmap')?.dataset.map]; if (!M || !r) return; const at = v / 1000 * M.all; let i = 1; while (i < M.d.length - 1 && M.d[i] < at) i++;
  const u = clamp((at - M.d[i - 1]) / Math.max(1e-6, M.d[i] - M.d[i - 1]), 0, 1), l = (a, b) => a + (b - a) * u, c = $('#bigmap .here'); c.setAttribute('cx', l(M.P[i - 1][0], M.P[i][0])); c.setAttribute('cy', l(M.P[i - 1][1], M.P[i][1]));
  let a = i, b = i; while (a > 0 && at - M.d[a] < 80) a--; while (b < M.d.length - 1 && M.d[b] - at < 80) b++; const km = at / M.all * r.dist, p = (M.pts[b].s - M.pts[a].s) / 60 / Math.max(.001, (M.d[b] - M.d[a]) / M.all * r.dist);
  $('#scrubtxt').textContent = `${fmt(km, 2)} km · ${clockTxt(l(M.pts[i - 1].s, M.pts[i].s))} · tempo ${p < 30 ? pace(p) : '–'} /km`;
}

/** Saves a route and puts it with a run: the one given, else an open run on that day, else a new session. */
function attachRun(r, sid, idx) {
  const twin = r.t0 && routes().find(x => x.t0 === r.t0); if (twin) { toast('Deze route had je al toegevoegd'); return twin.id; }
  const id = newId('r'); let s = sid && Store.data[sid], i = s?.items[idx];
  if (!i) { const f = sessions().find(x => x.date === r.date && x.items.some(q => q.x === 'run' && !q.route)); if (f) { sid = f.id; s = Store.data[sid]; i = s.items.find(q => q.x === 'run' && !q.route); } }
  if (i) { Object.assign(i, { route: id, dist: r.dist, min: r.min ?? i.min, d: r.min || i.min ? 1 : i.d }); Store.put(sid, s); }
  else { const plan = plannedType(r.date); Store.put(newId('s'), { date: r.date, type: 'run', title: 'Hardlopen', week: planWeek(r.date), st: 'done', t0: r.t0 || Date.now(), dur: r.min ? Math.round(r.min) : null, rpe: null, note: '', extra: plan && plan !== 'rest' && plan !== 'run' ? 1 : 0, items: [{ x: 'run', txt: '', rpe: 5, min: r.min, dist: r.dist, p: null, d: 1, route: id }] }); }
  Store.put(id, r); return id;
}
const dropRoutes = items => items.forEach(i => { if (i.route) Store.del(i.route); });

// ---- live recorder (phone version)
const Rec = {
  st: null, watch: null, lock: null, acc: null, err: '', spoken: 0,
  key: 'forge-run',
  load() { try { this.st = JSON.parse(localStorage.getItem(this.key)); if (this.st?.from) { this.st.ms += Math.max(0, (this.st.seen || this.st.from) - this.st.from); this.st.from = 0; } } catch { this.st = null; } },
  save() { try { if (this.st) { this.st.seen = Date.now(); localStorage.setItem(this.key, JSON.stringify(this.st)); } else localStorage.removeItem(this.key); } catch { this.err = 'Je telefoon heeft te weinig opslagruimte.'; } },
  ms() { return this.st ? this.st.ms + (this.st.from ? Date.now() - this.st.from : 0) : 0; },
  begin(sid, i) { this.st = { ms: 0, from: 0, segs: [], sid, i }; this.spoken = 0; go('run'); this.listen(); },
  listen() {
    if (this.watch !== null) return; this.err = '';
    this.watch = navigator.geolocation.watchPosition(p => this.fix(p), e => { this.err = e.code === 1 ? 'Geef FORGE toegang tot je locatie in de instellingen van je telefoon.' : 'Nog geen GPS. Ga naar buiten en wacht even.'; if (e.code === 1) this.mute(); this.paint(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  },
  mute() { if (this.watch !== null) navigator.geolocation.clearWatch(this.watch); this.watch = null; },
  async awake() { try { this.lock = await navigator.wakeLock?.request('screen'); } catch { this.lock = null; } },
  resume() { audio ||= new (window.AudioContext || window.webkitAudioContext)(); this.st.segs.push([]); this.st.from = Date.now(); this.listen(); this.awake(); this.save(); render(true); },
  pause() { this.st.ms = this.ms(); this.st.from = 0; this.lock?.release?.(); this.save(); render(true); },
  fix(p) {
    const c = p.coords; this.acc = c.accuracy; this.err = ''; this.pos = { la: c.latitude, lo: c.longitude, s: 0 };
    if (this.st?.from && c.accuracy <= 30) { this.st.segs.at(-1).push({ la: +c.latitude.toFixed(6), lo: +c.longitude.toFixed(6), e: c.altitude === null ? null : Math.round(c.altitude), t: Math.round(p.timestamp / 100) / 10, acc: Math.round(c.accuracy) }); if (Date.now() - (this.st.seen || 0) > 4000) this.save(); }
    this.paint();
  },
  tick() { const e = $('#r-time'); if (e) e.textContent = clockTxt(this.ms() / 1000); },
  paint() {
    if (UI.route !== 'run' || !this.st) return; const m = Track.measure(this.st.segs), sec = this.ms() / 1000, a = $('#r-gps'); if (!a) return;
    a.textContent = this.err || (this.acc === null ? 'GPS zoeken…' : this.acc <= 15 ? 'GPS is goed' : this.acc <= 30 ? 'GPS is redelijk' : 'GPS is zwak. Zoek een open plek.'); a.className = this.err || this.acc > 30 ? 'warn' : 'mut';
    $('#r-km').textContent = (m.d / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); $('#r-avg').textContent = m.d > 100 ? pace(sec / 60 / (m.d / 1000)) : '–';
    let i = m.pts.length - 1, z = m.pts[i]; while (i > 0 && z.d - m.pts[i].d < 100) i--; const v = z ? (z.s - m.pts[i].s) / 60 / Math.max(.001, (z.d - m.pts[i].d) / 1000) : 99; $('#r-now').textContent = m.d > 60 && v < 30 && this.st.from ? pace(v) : '–';
    const k = Math.floor(m.d / 1000); if (k > this.spoken) { this.spoken = k; const t = Track.splits(m.pts).sp[k - 1] || 0; try { navigator.vibrate?.(300); } catch {} beep(); if (profile().sound && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(`${k} kilometer. Laatste kilometer ${Math.floor(t / 60)} minuten en ${t % 60} seconden.`); u.lang = 'nl-NL'; speechSynthesis.speak(u); } }
    const el = $('#r-map'), pts = m.pts.length > 1 ? Track.simplify(m.pts, 300) : this.pos ? [this.pos] : []; if (el && pts.length) drawMap(el, pts, { tiles: mapOn(), dist: m.d / 1000 || .001 });
  },
  stop() {
    if (this.st.from) this.pause(); const r = Track.build(this.st.segs.filter(s => s.length), 'gps', { sec: this.ms() / 1000 }), done = () => { this.mute(); this.st = null; this.save(); };
    if (!r) return ask('Loop stoppen?', 'Er is nog geen route opgenomen. Er wordt niets bewaard.', 'Stoppen', () => { done(); go('today'); });
    ask('Loop opslaan?', `${fmt(r.dist, 2)} km in ${clockTxt(r.min * 60)}. Tik op annuleren om verder te lopen.`, 'Opslaan', () => { const { sid, i } = this.st, id = attachRun(r, sid, i); done(); if (sid && Store.data[sid]?.st === 'active') { UI.cur = sid; go('workout'); } else go('training'); setTimeout(() => routeSheet(id), 80); });
  }
};
setInterval(() => { if (Rec.st) Rec.tick(); }, 500);
document.addEventListener('visibilitychange', () => { if (!Rec.st) return; Rec.save(); if (!document.hidden && Rec.st.from) Rec.awake(); });
