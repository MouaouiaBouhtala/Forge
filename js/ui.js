// Reusable interface pieces: escaping, dialogs, toasts, charts.
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'], LONG = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
const dateTxt = (s, o = { day: 'numeric', month: 'short' }) => toDate(s).toLocaleDateString('nl-NL', o);
const niceDate = s => { const d = daysBetween(today(), s); return d === 0 ? 'Vandaag' : d === -1 ? 'Gisteren' : d === 1 ? 'Morgen' : dateTxt(s, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };

let toastT, undoFn = null; const toastEl = $('#toast');
/** Short message, optionally with Undo. Moves into an open dialog, because a dialog covers the page. */
function toast(t, undo = null) { undoFn = undo; (dlg.open ? dlg : document.body).append(toastEl); toastEl.innerHTML = `<span>${esc(t)}</span>${undo ? '<button data-a="undo">Ongedaan maken</button>' : ''}`; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), undo ? 6000 : 2600); }
const dlg = $('#sheet'); dlg.addEventListener('close', () => document.body.append(toastEl));
function sheet(title, body) {
  const d = dlg; document.body.append(toastEl);
  d.innerHTML = `<div><header><h2 id="sheet-title">${title}</h2><button class="ib" data-a="close" aria-label="Sluiten">${icon('x', 22)}</button></header>${body}</div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; drawCharts(); Figure.fillThumbs();
}
const closeSheet = () => { if (dlg.open) dlg.close(); };
let askFn = null;
function ask(title, text, yes, fn) { askFn = fn; sheet(title, `<p>${text}</p><div class="grid2"><button class="btn" data-a="close">Annuleren</button><button class="btn pri" data-a="ask-yes">${yes}</button></div>`); }

const ring = (pct, size, w, inner, over) => { const r = (size - w) / 2, c = 2 * Math.PI * r; return `<div class="ring"><svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--obsidian)" stroke-width="${w}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--${over ? 'warn' : 'lime'})" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - clamp(pct) / 100)}" ${pct <= 0 ? 'opacity="0"' : ''}/></svg><div>${inner}</div></div>`; };
const bar = pct => `<div class="bar"><i class="${pct > 110 ? 'over' : ''}" style="width:${clamp(pct)}%"></i></div>`;
const seg = (a, opts, cur) => `<div class="seg">${opts.map(([v, t]) => `<button data-a="${a}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(t)}</button>`).join('')}</div>`;

// Movement examples: still image in lists, moving figure in a sheet
const thumb = id => DEMOS[id] ? `<span class="th"><img data-th="${DEMOS[id].parts ? DEMOS[id].parts[0] : id}" alt="" width="56" height="56">${icon('play', 14)}</span>` : `<span class="th off">${icon('dumbbell')}</span>`;
const demoBox = id => { const d = DEMOS[id]; if (!d) return '<p class="mut">Voor eigen oefeningen is er geen bewegend voorbeeld.</p>'; const first = d.parts ? d.parts[0] : id; return `<div class="stage" id="stage" data-demo="${first}"><p class="wait">Voorbeeld laden…</p><p class="fail">Het voorbeeld kan nu niet worden geladen. Volg de stappen hieronder.</p><div class="ctl"><button data-a="fig-play" aria-label="Pauzeren of afspelen">${icon('pause')}</button><button data-a="fig-slow" aria-pressed="false">Langzaam</button><button data-a="fig-turn" aria-label="Draai het figuur">${icon('rotate-3d')}</button></div></div>${d.parts ? `<div class="parts">${d.parts.map((p, i) => `<button data-a="part" data-v="${p}" aria-pressed="${!i}">${thumb(p)}<span>${esc(DEMOS[p].name || exercise(p).name)}</span></button>`).join('')}</div>` : ''}<div id="howto">${howTo(first)}</div>`; };
const howTo = id => { const d = DEMOS[id]; return `${d.name ? `<div class="row sp" style="margin-bottom:10px"><h3>${esc(d.name)}</h3><span class="tag">${esc(d.dose)}</span></div>` : ''}<ol class="how">${d.how.map((h, i) => `<li><strong>${['Start', 'Beweging', 'Let op'][i]}</strong><span>${esc(h)}</span></li>`).join('')}</ol><dl class="mus"><dt><i></i>Primair</dt><dd>${d.prim.map(m => MUSCLE[m]).join(', ')}</dd>${d.sec.length ? `<dt><i class="s"></i>Secundair</dt><dd>${d.sec.map(m => MUSCLE[m]).join(', ')}</dd>` : ''}<dt>Materiaal</dt><dd>${esc(d.gear)}</dd></dl>`; };
const playDemo = () => { const el = $('#stage'); if (el) Figure.show(el, el.dataset.demo); };

// Charts: chart({type:'line'|'bar', pts:[{l:label, v:value, t:full label}], unit, goal, dec}) returns a slot; drawCharts() fills it at its real width.
let charts = [];
const chart = c => { charts.push(c); return `<div class="chart" data-c="${charts.length - 1}"></div>`; };
function drawCharts() {
  document.querySelectorAll('.chart').forEach(el => {
    const c = charts[el.dataset.c], W = el.clientWidth; if (!c || !W || el.dataset.w == W) return; el.dataset.w = W;
    const H = c.h || 170, vals = c.pts.map(p => p.v ?? 0), real = c.pts.filter(p => p.v !== null).map(p => p.v), T = 12, B = 24, L = 42, dec = c.dec ?? 1;
    let lo = c.type === 'bar' ? 0 : Math.min(...real), hi = Math.max(...real, c.goal || 0, c.type === 'bar' ? 1 : -1e9);
    if (c.type === 'line') { const pad = Math.max((hi - lo) * .15, hi * .01, .5); lo = Math.max(0, lo - pad); hi += pad; } else { const p = 10 ** Math.floor(Math.log10(hi)); hi = Math.max(2, [1, 2, 4, 6, 8, 10].map(m => m * p).find(v => v >= hi)); }
    const n = c.pts.length, step = (W - L) / n, x = i => c.type === 'bar' ? L + step * (i + .5) : n < 2 ? L + (W - L) / 2 : L + 6 + (W - L - 14) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
    const ticks = [lo, (lo + hi) / 2, hi].map(v => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${fmt(v, hi - lo < 8 && c.type === 'line' ? 1 : 0)}</text>`).join('');
    const every = Math.ceil(n * (c.type === 'bar' ? 48 : 66) / (W - L)), labels = c.pts.map((p, i) => (n - 1 - i) % every ? '' : `<text x="${x(i)}" y="${H - 4}" text-anchor="${i === n - 1 && c.type === 'line' && n > 1 ? 'end' : 'middle'}">${esc(p.l)}</text>`).join('');
    let g;
    if (c.type === 'bar') { const bw = Math.min(30, step * .62); g = c.pts.map((p, i) => `<rect data-i="${i}" x="${x(i) - bw / 2}" y="${y(vals[i])}" width="${bw}" height="${Math.max(0, H - B - y(vals[i]))}" rx="4" fill="var(--lime)"/>`).join(''); }
    else { const d = c.pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''); g = `<path d="${d}L${x(n - 1)} ${H - B}L${x(0)} ${H - B}Z" fill="var(--lime)" opacity=".1"/><path d="${d}" fill="none" stroke="var(--lime)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` + c.pts.map((p, i) => n > 24 && i < n - 1 ? '' : `<circle cx="${x(i)}" cy="${y(p.v)}" r="3.5" fill="var(--lime)"/>`).join(''); }
    const goal = c.goal ? `<line x1="${L}" x2="${W}" y1="${y(c.goal)}" y2="${y(c.goal)}" stroke="var(--chalk)" stroke-dasharray="4 4" opacity=".6"/>` : '';
    const read = i => { const p = c.pts[i]; return `<b>${p.x ? esc(p.x) : fmt(p.v, dec) + ' ' + esc(c.unit || '')}</b> · ${esc(p.t || p.l)}`; };
    const def = c.type === 'bar' ? Math.max(0, vals.findLastIndex(v => v > 0)) : n - 1;
    el.innerHTML = `<div class="read">${read(def)}</div><svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.alt || 'Grafiek')}. Laatste waarde ${fmt(vals[def], dec)} ${esc(c.unit || '')}.">${ticks}${goal}${g}<line class="cur" y1="${T}" y2="${H - B}" stroke="var(--chalk)" opacity="0"/>${labels}</svg>`;
    const cur = el.querySelector('.cur'), out = el.querySelector('.read');
    const move = e => { const px = (e.clientX - el.getBoundingClientRect().left); let b = 0; for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(b) - px)) b = i; out.innerHTML = read(b); if (c.type === 'line') { cur.setAttribute('x1', x(b)); cur.setAttribute('x2', x(b)); cur.setAttribute('opacity', .5); } else el.querySelectorAll('rect').forEach((r, i) => r.setAttribute('opacity', i === b ? 1 : .45)); };
    const leave = () => { out.innerHTML = read(def); cur.setAttribute('opacity', 0); el.querySelectorAll('rect').forEach(r => r.removeAttribute('opacity')); };
    el.onpointermove = move; el.onpointerdown = move; el.onpointerleave = leave;
  });
}
