// Storage. Documents live in the signed-in user's private space (data/users/<id>).
// Ids: profile | s_* session | d_<date> day (weight, food, recovery) | p_<date> plan override | x_* exercise | c_* food
const Store = {
  docs: {}, mode: 'loading', status: 'ok', demo: null, col: null, queue: {}, busy: {}, listeners: [],
  read(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } },
  write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  emit() { this.listeners.forEach(f => f()); },
  get data() { return this.demo || this.docs; },
  setStatus(s) { if (s !== this.status) { this.status = s; document.dispatchEvent(new Event('forge-status')); } },

  async init() {
    let db = null, uid = null;
    if (window.claude?.use) {
      const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]);
      db = d; uid = u ? await u.id() : null;
    }
    if (!db || !uid) { this.docs = this.read('forge-local'); this.mode = 'local'; return this.emit(); }
    this.col = db.collection('data/users/' + uid);
    this.queue = this.read('forge-queue');
    this.col.onSnapshot(snap => {
      const next = {};
      snap.docs.forEach(d => { next[d.id] = JSON.parse(JSON.stringify(d.data())); });
      const first = this.mode !== 'cloud';
      if (first && snap.metadata.fromCache) return;
      if (first) { // edits left over from a lost connection, or made without an account
        const local = this.read('forge-local');
        for (const id in local) if (!next[id] && !(id in this.queue)) this.queue[id] = local[id];
        for (const id in this.queue) if (this.queue[id] && next[id] && (next[id].u || 0) > (this.queue[id].u || 0)) delete this.queue[id];
      }
      for (const id in this.queue) { if (this.queue[id]) next[id] = this.queue[id]; else delete next[id]; }
      const changed = first || JSON.stringify(sortKeys(next)) !== JSON.stringify(sortKeys(this.docs));
      this.docs = next; this.mode = 'cloud';
      if (first) { if (this.write('forge-queue', this.queue)) try { localStorage.removeItem('forge-local'); } catch {} Object.keys(this.queue).forEach(id => this.flush(id)); }
      if (changed) this.emit();
    }, e => { this.setStatus('lost'); if (this.mode === 'loading') { this.mode = 'failed'; this.emit(); } });
  },

  put(id, doc) {
    doc.u = Date.now();
    this.data[id] = doc;
    if (this.demo) return;
    if (this.mode === 'local') return this.setStatus(this.write('forge-local', this.docs) ? 'ok' : 'full');
    this.queue[id] = JSON.parse(JSON.stringify(doc)); this.later(id);
  },
  del(id) {
    delete this.data[id];
    if (this.demo) return;
    if (this.mode === 'local') return this.write('forge-local', this.docs);
    this.queue[id] = null; this.later(id);
  },
  later(id) { this.write('forge-queue', this.queue); clearTimeout(this.busy['t' + id]); this.busy['t' + id] = setTimeout(() => this.flush(id), 500); },
  async flush(id) {
    if (this.busy[id] || !(id in this.queue) || !this.col) return;
    this.busy[id] = true; const v = this.queue[id];
    try {
      await (v ? this.col.doc(id).set(v) : this.col.doc(id).delete());
      if (this.queue[id] === v) delete this.queue[id];
      this.write('forge-queue', this.queue); this.setStatus('ok');
    } catch (e) {
      this.setStatus(e.code === 'quota_exceeded' ? 'full' : e.code === 'revoked' || e.code === 'not_granted' ? 'lost' : 'offline');
      if (this.status === 'offline') setTimeout(() => this.flush(id), 6000);
    }
    this.busy[id] = false;
    if (id in this.queue && this.queue[id] !== v) this.flush(id);
  }
};
const sortKeys = o => Object.keys(o).sort().map(k => [k, Object.entries(o[k]).sort((a, b) => a[0] < b[0] ? -1 : 1)]);
