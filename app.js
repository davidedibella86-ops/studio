/* Studio eCampus - Ricerca Operativa e Automazione Industriale
   App locale per Surface e Galaxy Z Fold: dispense PDF con penna, programma di studio, ripasso, simulazione d'esame, laboratori. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let D = window.DATA || null;
const NOMI = { ro: 'Ricerca Operativa', ai: 'Automazione Industriale' };
const PAGINE = { ro: 1582, ai: 1125 };
const BOXDAYS = [0, 1, 3, 7, 14, 30], PCORR = [0.25, 0.45, 0.65, 0.80, 0.90, 0.97];
const oggi = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
const dataDaGiorno = g => new Date(g * 86400000);
const GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
function etichettaGiorno(rel) {
  if (rel === 0) return 'oggi'; if (rel === 1) return 'domani';
  const d = dataDaGiorno(oggi() + rel); return `${GIORNI[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
function fold(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ------------------------------------------------------------ archivio locale (IndexedDB)
const DB = {
  db: null,
  open() {
    return new Promise((ok, ko) => {
      const q = indexedDB.open('studio-ecampus', 1);
      q.onupgradeneeded = () => { const d = q.result; d.createObjectStore('files'); d.createObjectStore('kv'); d.createObjectStore('ink'); };
      q.onsuccess = () => { this.db = q.result; ok(); };
      q.onerror = () => ko(q.error);
    });
  },
  get(store, key) { return new Promise((ok, ko) => { const q = this.db.transaction(store).objectStore(store).get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); }); },
  put(store, key, val) { return new Promise((ok, ko) => { const t = this.db.transaction(store, 'readwrite'); t.objectStore(store).put(val, key); t.oncomplete = () => ok(); t.onerror = () => ko(t.error); }); },
  del(store, key) { return new Promise((ok, ko) => { const t = this.db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = () => ok(); t.onerror = () => ko(t.error); }); },
  all(store) {
    return new Promise((ok, ko) => {
      const out = {}; const q = this.db.transaction(store).objectStore(store).openCursor();
      q.onsuccess = () => { const c = q.result; if (c) { out[c.key] = c.value; c.continue(); } else ok(out); }; q.onerror = () => ko(q.error);
    });
  },
};

// ------------------------------------------------------------ stato e salvataggio
let S = null, INKT = {}, ultimaPenna = 0;
function statoVuoto() {
  return { corso: 'ro', esame: { ro: '', ai: '' }, rec: { ro: {}, ai: {} }, les: { ro: {}, ai: {} }, piano: { ro: {}, ai: {} },
    pag: { ro: 0, ai: 0 }, timbri: [], storia: [], esami: [], aperte: { ro: {}, ai: {} }, splitW: 58, splitH: 46, nuove: { ro: {}, ai: {} } };
}
let salvaT = null;
function salva() { clearTimeout(salvaT); salvaT = setTimeout(() => { DB.put('kv', 'stato', S).catch(() => {}); try { localStorage.setItem('studio-stato', JSON.stringify(S)); } catch (e) {} }, 300); }
async function carica() {
  let s = null;
  try { INKT = (await DB.get('kv', 'inkT')) || {}; } catch (e) {}
  try { s = await DB.get('kv', 'stato'); } catch (e) {}
  if (!s) { try { s = JSON.parse(localStorage.getItem('studio-stato') || 'null'); } catch (e) {} }
  S = Object.assign(statoVuoto(), s || {});
  for (const k of ['esame', 'rec', 'les', 'piano', 'pag', 'aperte', 'nuove']) S[k] = Object.assign(statoVuoto()[k], S[k] || {});
}
const C = () => D[S.corso];
function timbro() { const g = oggi(); if (!S.timbri.includes(g)) { S.timbri.push(g); } }
function serie() { let n = 0, g = oggi(); if (!S.timbri.includes(g)) g--; while (S.timbri.includes(g)) { n++; g--; } return n; }

// ------------------------------------------------------------ ripasso spaziato (Leitner)
function rec(qi, cid = S.corso) { return S.rec[cid][qi] || [0, 0, 0]; }   // [box, scadenza, errori]
function valuta(qi, ok, cid = S.corso) {
  const r = rec(qi, cid).slice(), g = oggi();
  if (r[0] === 0) { const n = S.nuove[cid]; n[g] = (n[g] || 0) + 1; }
  const b = ok ? Math.min(5, r[0] + 1) : 1;
  let due = g + BOXDAYS[b];
  const ex = giornoEsame(cid); if (ex && ex > g + 1 && due > ex - 1) due = ex - 1;
  r[0] = b; r[1] = due; if (!ok) r[2]++; r[3] = Date.now();
  S.rec[cid][qi] = r; timbro(); registraStoria(cid); salva();
}
function votoStimato(cid = S.corso) {
  const ch = D[cid].chiuse; let s = 0; for (let i = 0; i < ch.length; i++) s += PCORR[rec(i, cid)[0]]; return s / ch.length * 24;
}
function viste(cid = S.corso) { return Object.values(S.rec[cid]).filter(r => r[0] > 0).length; }
function scadute(cid = S.corso) { const g = oggi(); return Object.values(S.rec[cid]).filter(r => r[0] > 0 && r[1] <= g).length; }
function prossimaDomanda(cid = S.corso, escludi = -1) {
  const ch = D[cid].chiuse, g = oggi();
  const due = []; for (let i = 0; i < ch.length; i++) { const r = rec(i, cid); if (r[0] > 0 && r[1] <= g && i !== escludi) due.push(i); }
  if (due.length) return due[Math.floor(Math.random() * due.length)];
  // domande nuove: prima quelle delle lezioni già studiate, poi in ordine di lezione
  const nuove = []; for (let i = 0; i < ch.length; i++) if (rec(i, cid)[0] === 0 && i !== escludi) nuove.push(i);
  if (nuove.length) { const st = nuove.filter(i => lesFatta(ch[i].les, cid) || lesLetta(ch[i].les, cid)); return (st.length ? st : nuove)[0]; }
  let best = 0; for (let k = 0; k < 40; k++) { const i = Math.floor(Math.random() * ch.length); if (i !== escludi && rec(i, cid)[0] <= rec(best, cid)[0]) best = i; }
  return best;
}
function registraStoria(cid) {
  const g = oggi(), v = Math.round(votoStimato(cid) * 10) / 10;
  const e = S.storia.find(x => x.d === g && x.c === cid); if (e) e.v = v; else S.storia.push({ d: g, c: cid, v });
}

// ------------------------------------------------------------ programma di studio
function giornoEsame(cid = S.corso) { const s = S.esame[cid]; if (!s) return 0; const [y, m, d] = s.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
function giorniEsame(cid = S.corso) { const g = giornoEsame(cid); return g ? g - oggi() : null; }
function lesStato(k, cid = S.corso) { return S.les[cid][k] || { l: 0, f: 0, s: 0 }; }
function lesFatta(k, cid = S.corso) { return k >= 0 && !!lesStato(k, cid).f; }
function lesLetta(k, cid = S.corso) { return k >= 0 && !!lesStato(k, cid).l; }
const pesoLez = l => 2 + l.nq;
function pesoGiornaliero(cid = S.corso) {
  const L = D[cid].lezioni; let W = 0, n = 0;
  L.forEach((l, k) => { if (l.piano && !lesFatta(k, cid)) { W += pesoLez(l); n++; } });
  if (!n) return 0;
  const ge = giorniEsame(cid); const giorni = ge == null ? n : Math.max(1, ge - 3);
  return Math.ceil(W / giorni);
}
function pianoOggi(cid = S.corso) {
  const p = S.piano[cid], g = oggi();
  if (p.d !== g) {
    const L = D[cid].lezioni, target = pesoGiornaliero(cid); let acc = 0; const out = [];
    for (let k = 0; k < L.length && out.length < 8; k++) {
      if (!L[k].piano || lesFatta(k, cid)) continue;
      if (out.length && acc >= target) break;
      out.push(k); acc += pesoLez(L[k]);
    }
    p.d = g; p.l = out; salva();
  }
  return p.l;
}
function prossimaLezioneOggi(cid = S.corso) { return pianoOggi(cid).find(k => !lesFatta(k, cid)) ?? -1; }
function pianoGiorni(cid = S.corso) {
  const L = D[cid].lezioni, target = Math.max(1, pesoGiornaliero(cid)), out = {}; let d = 0, acc = 0;
  const oggiL = pianoOggi(cid).filter(k => !lesFatta(k, cid));
  oggiL.forEach(k => { out[k] = 0; acc += pesoLez(L[k]); });
  for (let k = 0; k < L.length; k++) {
    if (!L[k].piano || lesFatta(k, cid) || k in out) continue;
    if (acc >= target) { d++; acc = 0; }
    out[k] = d; acc += pesoLez(L[k]);
  }
  return out;
}

// ------------------------------------------------------------ PDF delle dispense
const docs = {};
// il PDF non viene mai letto tutto in memoria: pdf.js chiede solo i pezzi che servono (indispensabile sul telefono, RO pesa 96 MB)
function apriPdf(blob) {
  const T = class extends pdfjsLib.PDFDataRangeTransport {
    requestDataRange(da, a) { blob.slice(da, a).arrayBuffer().then(b => this.onDataRange(da, new Uint8Array(b)), e => toast('Errore di lettura della dispensa: ' + erroreTesto(e))); }
  };
  return pdfjsLib.getDocument({ range: new T(blob.size, null), length: blob.size, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true, isEvalSupported: false }).promise;
}
async function documento(cid) {
  if (docs[cid]) return docs[cid];
  const blob = await DB.get('files', cid).catch(() => null);
  if (!blob) return null;
  docs[cid] = apriPdf(blob).catch(e => { delete docs[cid]; throw e; });
  return docs[cid];
}
const erroreTesto = e => (e && (e.name || e.message)) ? `${e.name || 'Errore'}${e.message ? ': ' + e.message : ''}` : String(e);

// zip delle dispense scelto senza estrarlo: si leggono i PDF che contiene (scompattati a pezzi, senza caricarli in memoria)
async function pdfDaZip(f) {
  const coda = new DataView(await f.slice(Math.max(0, f.size - 66000)).arrayBuffer());
  let e = -1; for (let i = coda.byteLength - 22; i >= 0; i--) if (coda.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('zip non valido');
  const n = coda.getUint16(e + 10, true), cdSize = coda.getUint32(e + 12, true), cdOff = coda.getUint32(e + 16, true);
  const cd = new DataView(await f.slice(cdOff, cdOff + cdSize).arrayBuffer()), out = [];
  for (let i = 0, k = 0; k < n; k++) {
    const metodo = cd.getUint16(i + 10, true), comp = cd.getUint32(i + 20, true), ln = cd.getUint16(i + 28, true), lx = cd.getUint16(i + 30, true), lc = cd.getUint16(i + 32, true), off = cd.getUint32(i + 42, true);
    const nome = new TextDecoder().decode(new Uint8Array(cd.buffer, i + 46, ln)); i += 46 + ln + lx + lc;
    if (!/\.pdf$/i.test(nome)) continue;
    const lh = new DataView(await f.slice(off, off + 30).arrayBuffer()), inizio = off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const dati = f.slice(inizio, inizio + comp);
    const blob = metodo === 0 ? dati : await new Response(dati.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    out.push(new File([blob], nome.split('/').pop(), { type: 'application/pdf' }));
  }
  return out;
}
const COLORI = { penna: ['#24408e', '#b83227', '#2b2f33'], evid: ['#f2d544', '#8fd3a5', '#f5a6c8'] };
const SPESSORI = { penna: [0.0012, 0.0022, 0.0036], evid: [0.009, 0.016, 0.026] };   // in frazione della larghezza della pagina
const strumento = Object.assign({ tipo: 'mano', colore: '#24408e', ultimo: 'penna', col: { penna: '#24408e', evid: '#f2d544' }, sp: { penna: 1, evid: 1 } },
  (() => { try { const s = JSON.parse(localStorage.getItem('studio-strumenti') || '{}'); return { ultimo: s.ultimo || 'penna', col: Object.assign({ penna: '#24408e', evid: '#f2d544' }, s.col), sp: Object.assign({ penna: 1, evid: 1 }, s.sp) }; } catch (e) { return {}; } })());
function salvaStrumenti() { try { localStorage.setItem('studio-strumenti', JSON.stringify({ ultimo: strumento.ultimo, col: strumento.col, sp: strumento.sp })); } catch (e) {} }

class Viewer {
  constructor(el, cid, pagina, opts = {}) {
    this.el = el; this.cid = cid; this.p = pagina ?? S.pag[cid] ?? 0; this.zoom = 1; this.opts = opts; this.task = null; this.strokes = []; this.dpr = window.devicePixelRatio || 1;
    el.innerHTML = `<div class="viewer">
      <div class="vbar">
        <button class="tool" data-a="prev" title="Pagina precedente (freccia sinistra)"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
        <span class="pg"><input type="number" min="1" aria-label="Pagina"><span class="dtot"> / <span class="tot">-</span></span></span>
        <button class="tool" data-a="next" title="Pagina successiva (freccia destra)"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
        <span class="sep"></span>
        <button class="tool" data-a="zm" title="Rimpicciolisci"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
        <button class="tool" data-a="zp" title="Ingrandisci"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>
        <span class="sep"></span>
        <button class="tool" data-t="mano" title="Scorri (dito e mouse)"><svg viewBox="0 0 24 24"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4-1-6-4l-2-3a1.5 1.5 0 0 1 2.5-1.6L8 13"/></svg></button>
        <button class="tool" data-t="penna" title="Penna"><svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3"/></svg></button>
        <button class="tool" data-t="evid" title="Evidenziatore"><svg viewBox="0 0 24 24"><path d="M9 15l-3 5h6l1-2M9 15l7-11 4 3-7 11z"/></svg></button>
        <button class="tool" data-t="gomma" title="Gomma"><svg viewBox="0 0 24 24"><path d="M4 16l8-8 6 6-6 6H8zM9 20h11"/></svg></button>
        <span class="colori"></span>
        <button class="tool" data-a="undo" title="Annulla l'ultimo tratto"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
      </div>
      <div class="vlez"></div>
      <div class="vscroll"><div class="vpage"><canvas class="pdf"></canvas><canvas class="ink"></canvas></div></div>
    </div>`;
    this.sc = $('.vscroll', el); this.pg = $('.vpage', el); this.cv = $('canvas.pdf', el); this.ink = $('canvas.ink', el);
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a, t = e.target.closest('[data-t]')?.dataset.t, col = e.target.closest('[data-c]')?.dataset.c, sp = e.target.closest('[data-sp]')?.dataset.sp;
      if (a === 'prev') this.vai(this.p - 1); else if (a === 'next') this.vai(this.p + 1);
      else if (a === 'zp') { this.zoom = Math.min(3, this.zoom * 1.25); this.render(); } else if (a === 'zm') { this.zoom = Math.max(.5, this.zoom / 1.25); this.render(); }
      else if (a === 'undo') { this.strokes.pop(); this.disegnaInk(); this.salvaInk(); }
      if (t) { strumento.tipo = t; if (t !== 'mano' && t !== 'gomma') strumento.ultimo = t; salvaStrumenti(); this.barra(); }
      const tt = strumento.tipo === 'evid' || strumento.tipo === 'penna' ? strumento.tipo : null;
      if (col && tt) { strumento.col[tt] = col; salvaStrumenti(); this.barra(); }
      if (sp != null && tt) { strumento.sp[tt] = +sp; salvaStrumenti(); this.barra(); }
    });
    $('.pg input', el).addEventListener('change', e => this.vai(parseInt(e.target.value, 10) - 1));
    this.inkEventi();
    this.ro = new ResizeObserver(() => { clearTimeout(this.rt); this.rt = setTimeout(() => this.render(), 120); }); this.ro.observe(this.sc);
    this.tasti = e => { if (e.target.matches('input,textarea')) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') { this.vai(this.p + 1); e.preventDefault(); } if (e.key === 'ArrowLeft' || e.key === 'PageUp') { this.vai(this.p - 1); e.preventDefault(); } };
    document.addEventListener('keydown', this.tasti);
    this.barra(); this.avvia();
  }
  distruggi() { document.removeEventListener('keydown', this.tasti); this.ro.disconnect(); }
  barra() {
    $$('[data-t]', this.el).forEach(b => b.classList.toggle('on', b.dataset.t === strumento.tipo));
    const t = strumento.tipo === 'evid' ? 'evid' : strumento.tipo === 'penna' ? 'penna' : null;
    $('.colori', this.el).innerHTML = t ? `<span class="sep"></span>` + COLORI[t].map(c => `<button class="tool${c === strumento.col[t] ? ' on' : ''}" data-c="${c}" title="Colore"><i class="dot" style="background:${c}"></i></button>`).join('') +
      `<span class="sep"></span>` + [0, 1, 2].map(i => `<button class="tool${i === strumento.sp[t] ? ' on' : ''}" data-sp="${i}" title="${['Tratto sottile', 'Tratto medio', 'Tratto spesso'][i]}"><i class="dot" style="background:${strumento.col[t]};width:${[5, 10, 16][i]}px;height:${[5, 10, 16][i]}px${t === 'evid' ? ';border-radius:2px' : ''}"></i></button>`).join('') + `<span class="sep"></span>` : '';
    this.pg.classList.toggle('disegno', strumento.tipo !== 'mano');
  }
  async avvia() {
    try { this.doc = await documento(this.cid); } catch (e) { this.doc = null; this.errore = erroreTesto(e); }
    if (!this.doc) {
      if (this.errore) { this.sc.innerHTML = `<div class="vuoto"><h3>Non riesco ad aprire la dispensa</h3><p class="muted small">${esc(this.errore)}</p><p class="muted">Prova a caricarla di nuovo da Impostazioni.</p><button class="btn primario" onclick="vai('impostazioni')">Impostazioni</button></div>`; $('.tot', this.el).textContent = PAGINE[this.cid]; return; }
      this.sc.innerHTML = `<div class="vuoto"><h3>Dispensa non ancora caricata</h3><p class="muted">Carica una volta sola il PDF di ${NOMI[this.cid]} dalla cartella "dispense" che hai scaricato: resta salvato su questo dispositivo.</p><button class="btn primario" onclick="vai('impostazioni')">Carica le dispense</button></div>`;
      $('.tot', this.el).textContent = PAGINE[this.cid]; return;
    }
    $('.tot', this.el).textContent = this.doc.numPages;
    this.vai(this.p, true);
  }
  lezDiPagina(p) { return D[this.cid].lezioni.findIndex(l => p >= l.s && p <= l.e); }
  async vai(p, forza) {
    if (!this.doc) { this.p = p; return; }
    p = Math.max(0, Math.min(this.doc.numPages - 1, p | 0));
    if (p === this.p && !forza && this.cv.width) return;
    this.p = p; S.pag[this.cid] = p; salva();
    $('.pg input', this.el).value = p + 1;
    const k = this.lezDiPagina(p), L = D[this.cid].lezioni[k];
    $('.vlez', this.el).textContent = L ? `Lezione ${L.n}: ${L.t}  (pagina ${p - L.s + 1} di ${L.e - L.s + 1})` : '';
    this.strokes = (await DB.get('ink', `${this.cid}:${p}`).catch(() => null)) || [];
    await this.render(); this.sc.scrollTop = 0;
    this.opts.onPage?.(p);
  }
  async render() {
    if (!this.doc) return;
    const page = await this.doc.getPage(this.p + 1);
    const base = page.getViewport({ scale: 1 });
    const w = Math.max(200, (this.sc.clientWidth - 28) * this.zoom);
    const scale = w / base.width, vp = page.getViewport({ scale: scale * this.dpr });
    const cw = Math.round(base.width * scale), ch = Math.round(base.height * scale);
    this.pg.style.width = cw + 'px'; this.pg.style.height = ch + 'px';
    const off = document.createElement('canvas'); off.width = vp.width; off.height = vp.height;
    if (this.task) { try { this.task.cancel(); } catch (e) {} }
    this.task = page.render({ canvasContext: off.getContext('2d'), viewport: vp });
    try { await this.task.promise; } catch (e) { return; }
    this.cv.width = off.width; this.cv.height = off.height; this.cv.style.width = cw + 'px'; this.cv.style.height = ch + 'px';
    this.cv.getContext('2d').drawImage(off, 0, 0);
    this.ink.width = off.width; this.ink.height = off.height; this.ink.style.width = cw + 'px'; this.ink.style.height = ch + 'px';
    this.disegnaInk();
    this.onRender?.(ch);
  }
  disegnaInk() {
    const c = this.ink.getContext('2d'), W = this.ink.width, H = this.ink.height;
    c.clearRect(0, 0, W, H);
    for (const s of this.strokes) this.tratto(c, s, W, H);
  }
  tratto(c, s, W, H) {
    if (s.p.length < 2) return;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = s.c; c.globalAlpha = s.a; c.lineWidth = s.w * W;
    if (s.a < 1) c.globalCompositeOperation = 'multiply';
    c.beginPath(); c.moveTo(s.p[0] * W, s.p[1] * H);
    for (let i = 2; i < s.p.length; i += 2) c.lineTo(s.p[i] * W, s.p[i + 1] * H);
    c.stroke(); c.restore();
  }
  salvaInk() { const k = `${this.cid}:${this.p}`; (this.strokes.length ? DB.put('ink', k, this.strokes) : DB.del('ink', k)).catch(() => {}); INKT[k] = Date.now(); DB.put('kv', 'inkT', INKT).catch(() => {}); }
  inkEventi() {
    let cur = null, pan = null, gomma = false;
    const pos = e => { const r = this.ink.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const cancella = (x, y) => {
      const W = this.ink.width, H = this.ink.height, tol = 12 * this.dpr;
      const prima = this.strokes.length;
      this.strokes = this.strokes.filter(s => { for (let i = 0; i < s.p.length; i += 2) if (Math.hypot((s.p[i] - x) * W, (s.p[i + 1] - y) * H) < tol + s.w * W / 2) return false; return true; });
      if (this.strokes.length !== prima) { this.disegnaInk(); this.salvaInk(); }
    };
    this.ink.addEventListener('pointerdown', e => {
      if (e.pointerType === 'pen') ultimaPenna = Date.now();
      else if (e.pointerType === 'touch' && (cur || Date.now() - ultimaPenna < 600)) return;   // il palmo appoggiato mentre si scrive
      const disegna = e.pointerType === 'pen' || (strumento.tipo !== 'mano' && e.pointerType !== 'touch');
      if (!disegna) { pan = { y: e.clientY, x: e.clientX, st: this.sc.scrollTop, sl: this.sc.scrollLeft }; this.ink.setPointerCapture(e.pointerId); return; }
      this.ink.setPointerCapture(e.pointerId); e.preventDefault();
      let tipo = strumento.tipo === 'mano' ? strumento.ultimo : strumento.tipo;
      gomma = tipo === 'gomma' || (e.buttons & 32) !== 0 || (e.pointerType === 'pen' && (e.buttons & 2) !== 0);
      const [x, y] = pos(e);
      if (gomma) { cancella(x, y); return; }
      cur = { c: strumento.col[tipo], a: tipo === 'evid' ? 0.4 : 1, w: SPESSORI[tipo][strumento.sp[tipo]], p: [x, y] };
    });
    this.ink.addEventListener('pointermove', e => {
      if (e.pointerType === 'pen') { ultimaPenna = Date.now(); if (!e.buttons) this.pg.classList.add('penna-vicina'); }
      if (pan) { this.sc.scrollTop = pan.st - (e.clientY - pan.y); this.sc.scrollLeft = pan.sl - (e.clientX - pan.x); return; }
      if (gomma && e.buttons) { const [x, y] = pos(e); cancella(x, y); return; }
      if (!cur) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      const c = this.ink.getContext('2d'), W = this.ink.width, H = this.ink.height;
      for (const ev of evs) { const [x, y] = pos(ev); cur.p.push(x, y); }
      this.disegnaInk(); this.tratto(c, cur, W, H);
    });
    const fine = () => {
      if (cur && cur.p.length >= 4) { this.strokes.push(cur); this.salvaInk(); }
      cur = null; pan = null; gomma = false; this.disegnaInk();
    };
    this.ink.addEventListener('pointerup', fine);
    this.ink.addEventListener('pointercancel', e => {
      // se il browser ha preso la penna per scorrere, da ora la penna scrive sempre e il dito scorre a mano
      if (e.pointerType === 'pen' && !this.pg.classList.contains('penna-sempre')) { this.pg.classList.add('penna-sempre'); try { localStorage.setItem('studio-penna-sempre', '1'); } catch (er) {} }
      fine();
    });
    this.ink.addEventListener('pointerleave', e => { if (e.pointerType === 'pen') this.pg.classList.remove('penna-vicina'); });
    if (localStorage.getItem('studio-penna-sempre')) this.pg.classList.add('penna-sempre');
  }
}

// ------------------------------------------------------------ navigazione e layout
let viewer = null, schermata = 'home', timerEsame = null;
function vai(nome, ...args) {
  if (viewer) { viewer.distruggi(); viewer = null; }
  clearInterval(timerEsame);
  schermata = nome;
  $$('#rail .nav-b').forEach(b => b.classList.toggle('on', b.dataset.go === nome || (nome === 'lezione' && b.dataset.go === 'programma')));
  const m = $('#main'); m.scrollTop = 0;
  return (SCHERMATE[nome] || SCHERMATE.home)(m, ...args);
}
window.vai = vai;
function selettoreCorso(corto) {
  return `<div class="seg${corto ? ' corto' : ''}" role="tablist" aria-label="Corso">${['ro', 'ai'].map(c => `<button data-corso="${c}" class="${S.corso === c ? 'on' : ''}" title="${NOMI[c]}">${corto ? c.toUpperCase() : `<span class="lungo">${NOMI[c]}</span><span class="corto">${c.toUpperCase()}</span>`}</button>`).join('')}</div>`;
}
function attivaSelettore(m, ricarica) {
  $$('[data-corso]', m).forEach(b => b.onclick = () => { S.corso = b.dataset.corso; salva(); ricarica(); });
}
// schermo diviso: dispensa a sinistra, pannello a destra
function divisa(m, cid, pagina, opts) {
  // larghezza: quella scelta dall'utente; sugli schermi stretti in orizzontale (Fold aperto) si parte da metà e metà
  const w = S.splitWset || innerWidth > 1100 ? S.splitW : 52;
  m.innerHTML = `<div class="split" style="--w:${w}%;--h:${S.splitHset ? S.splitH + '%' : '46%'}"><div class="sx"></div><div class="divisore" title="Trascina per allargare"></div><div class="dx"><button class="mostra-slide" type="button"><svg viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5zM15 3v4h4"/></svg><span>Mostra la slide</span></button><div class="pannello"></div></div></div>`;
  viewer = new Viewer($('.sx', m), cid, pagina, opts);
  const div = $('.divisore', m), sp = $('.split', m), sx = $('.sx', m);
  const verticale = () => getComputedStyle(sp).flexDirection === 'column';
  // schermo diviso verticale: se l'utente non ha scelto, la parte della slide è alta quanto la slide intera (al massimo 62%)
  viewer.onRender = h => {
    if (S.splitHset || !verticale() || getComputedStyle(sx).display === 'none') return;
    const testa = $('.vbar', sx).offsetHeight + $('.vlez', sx).offsetHeight, tot = sp.clientHeight;
    sp.style.setProperty('--h', Math.round(Math.min(tot * 0.62, Math.max(tot * 0.3, testa + h + 30))) + 'px');
  };
  $('.mostra-slide', m).onclick = () => { const on = sp.classList.toggle('slide-aperta'); $('.mostra-slide span', m).textContent = on ? 'Nascondi la slide' : 'Mostra la slide'; };
  div.addEventListener('pointerdown', e => {
    div.setPointerCapture(e.pointerId);
    const col = verticale();
    const mv = ev => {
      const r = sp.getBoundingClientRect();
      if (col) { S.splitH = Math.max(20, Math.min(75, (ev.clientY - r.top) / r.height * 100)); S.splitHset = true; sp.style.setProperty('--h', S.splitH + '%'); }
      else { S.splitW = Math.max(25, Math.min(75, (ev.clientX - r.left) / r.width * 100)); S.splitWset = true; sp.style.setProperty('--w', S.splitW + '%'); }
    };
    const up = () => { div.removeEventListener('pointermove', mv); div.removeEventListener('pointerup', up); salva(); };
    div.addEventListener('pointermove', mv); div.addEventListener('pointerup', up);
  });
  div.addEventListener('dblclick', () => { S.splitHset = S.splitWset = false; salva(); vai(schermata); });
  return $('.pannello', m);
}
function mostraSlide() { const sp = $('.split'); if (sp && !sp.classList.contains('slide-aperta') && getComputedStyle($('.sx', sp)).display === 'none') $('.mostra-slide', sp).click(); }
function imgs(list) { return (list || []).map(n => `<img class="qimg" src="${window.IMG?.[n] || `img/${esc(n)}.png`}" alt="Figura della domanda">`).join(''); }

// ------------------------------------------------------------ HOME
function home(m) {
  const c = C(), cid = S.corso, ge = giorniEsame();
  const L = c.lezioni, piano = L.filter(l => l.piano).length, fatte = L.filter((l, k) => l.piano && lesFatta(k)).length;
  const nx = prossimaLezioneOggi(), lez = nx >= 0 ? L[nx] : null;
  const vs = votoStimato(), vist = viste();
  const sca = scadute();
  const ultimo = S.esami.filter(e => e.c === cid).slice(-1)[0];
  m.innerHTML = `<div class="page">
    <div class="riga" style="justify-content:space-between"><div><h1>Buongiorno, si studia</h1><p class="sub">Gli ultimi due esami: un po' ogni giorno fino alla data dell'appello.</p></div>${selettoreCorso()}</div>
    <div class="cartiglio">
      <div><div class="cella-t">Insegnamento</div><div class="titolo">${esc(c.nome)}</div><div class="muted small">Ingegneria Informatica e dell'Automazione</div></div>
      <div><div class="cella-t">Esame</div><div class="cella-v">${ge == null ? '<small>senza data</small>' : ge > 0 ? `${ge} <small>${ge === 1 ? 'giorno' : 'giorni'}</small>` : ge === 0 ? 'oggi' : '<small>passato</small>'}</div></div>
      <div><div class="cella-t">Chiuse giuste stimate</div><div class="cella-v" style="color:${vs >= 18 ? 'var(--ok)' : vs >= 14 ? '#8a6d00' : 'var(--ko)'}">${vs.toFixed(1)} <small>/ 24</small></div></div>
      <div><div class="cella-t">Lezioni completate</div><div class="cella-v">${fatte} <small>/ ${piano}</small></div></div>
      <div class="riga2"><label>Data dell'esame <input type="date" id="dataEsame" value="${S.esame[cid] || ''}"></label>
        <span class="muted small">Domande viste ${vist} di ${c.chiuse.length} - da ripassare oggi ${sca} - serie di studio ${serie()} ${serie() === 1 ? 'giorno' : 'giorni'}</span></div>
    </div>
    <div class="oggi">
      <div class="num">${lez ? lez.n : '✓'}</div>
      <div class="testo">${lez ? `<div class="muted small">Lezione di oggi</div><h3 style="font-size:21px;margin:2px 0">${esc(lez.t)}</h3><div class="muted small">${lez.H.length} concetti, ${lez.nq} domande del paniere, slide da pagina ${lez.s + 1} a ${lez.e + 1}</div>` : `<h3>Lezioni di oggi completate</h3><div class="muted small">Puoi andare avanti con il programma o fare un ripasso.</div>`}</div>
      ${lez ? `<button class="btn primario" id="studia">Studia la lezione</button>` : `<button class="btn primario" onclick="vai('programma')">Apri il programma</button>`}
    </div>
    <h2>Cosa vuoi fare</h2>
    <div class="griglia g3">
      <button class="tile" onclick="vai('ripasso')"><b>Ripasso</b><span>${sca ? `${sca} domande da ripassare oggi` : 'Domande nuove e ripetizione spaziata'}, con la slide accanto.</span></button>
      <button class="tile" onclick="vai('esame')"><b>Simulazione d'esame</b><span>24 chiuse e 2 aperte in 60 minuti.${ultimo ? ` Ultima: ${ultimo.v}/30.` : ''}</span></button>
      <button class="tile" onclick="vai('aperte')"><b>Domande aperte</b><span>Scrivi a penna e confronta con la risposta modello.</span></button>
      <button class="tile" onclick="vai('dispense')"><b>Dispense</b><span>Slide con penna ed evidenziatore, indice e ricerca.</span></button>
      <button class="tile" onclick="vai('lab')"><b>Laboratori</b><span>${cid === 'ro' ? 'Simplesso, metodo grafico, grafi passo passo.' : 'Scheduling RMPO/EDF e reti di Petri da provare.'}</span></button>
      <button class="tile" onclick="vai('programma')"><b>Programma di studio</b><span>Le lezioni giorno per giorno fino all'esame.</span></button>
    </div>
    ${grafico(cid)}
  </div>`;
  attivaSelettore(m, () => vai('home'));
  Promise.all(['ro', 'ai'].map(c => DB.get('files', c).catch(() => null))).then(f => {
    if (f.every(Boolean) || schermata !== 'home') return;
    $('.cartiglio', m).insertAdjacentHTML('beforebegin', `<div class="msg" style="display:flex;gap:12px;align-items:center;justify-content:space-between"><span>Per vedere le slide accanto alle domande carica i PDF delle dispense (una volta sola).</span><button class="btn mini primario" onclick="vai('impostazioni')">Carica le dispense</button></div>`);
  });
  $('#dataEsame', m).onchange = e => { S.esame[cid] = e.target.value; S.piano[cid] = {}; salva(); vai('home'); toast(e.target.value ? 'Data dell\'esame salvata: il programma è stato ricalcolato' : 'Data dell\'esame tolta'); };
  if (lez) $('#studia', m).onclick = () => vai('lezione', nx);
}
function grafico(cid) {
  const pts = S.storia.filter(x => x.c === cid).slice(-30); if (pts.length < 2) return '';
  const W = 760, H = 150, x0 = 34, y0 = 10, w = W - x0 - 10, h = H - 34;
  const X = i => x0 + i * w / (pts.length - 1), Y = v => y0 + h - v / 24 * h;
  const ess = pS => S.esami.filter(e => e.c === cid);
  let path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  return `<h2>Andamento</h2><div class="foglio"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Chiuse giuste stimate negli ultimi giorni">
    ${[0, 6, 12, 18, 24].map(v => `<line x1="${x0}" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 18 ? '#9bc7ab' : '#e2e9e7'}"/><text x="4" y="${Y(v) + 4}" font-size="11" fill="#5d656d">${v}</text>`).join('')}
    <path d="${path}" fill="none" stroke="#24408e" stroke-width="2.5"/>
    ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="3" fill="#24408e"/>`).join('')}
    <text x="${x0}" y="${H - 4}" font-size="11" fill="#5d656d">${etichettaGiorno(pts[0].d - oggi())}</text><text x="${W - 10}" y="${H - 4}" font-size="11" fill="#5d656d" text-anchor="end">oggi</text>
  </svg><div class="muted small">Chiuse giuste stimate all'esame (su 24); la linea verde è la sufficienza.</div></div>`;
}

// ------------------------------------------------------------ PROGRAMMA
function programma(m) {
  const c = C(), cid = S.corso, dOf = pianoGiorni(), ge = giorniEsame();
  const righe = c.lezioni.map((l, k) => ({ l, k })).filter(x => x.l.piano);
  const last = Math.max(-1, ...Object.values(dOf));
  m.innerHTML = `<div class="page">
    <div class="riga" style="justify-content:space-between"><div><h1>Programma di studio</h1>
    <p class="sub">${ge == null ? 'Senza data d\'esame: circa una lezione al giorno. Inserisci la data nella Home per distribuire le lezioni fino all\'appello.' : ge > 0 ? `Esame tra ${ge} giorni. Le lezioni sono distribuite fino a 3 giorni prima, più tempo a quelle con più domande.${last >= 0 ? ` Fine prevista: ${etichettaGiorno(last)}.` : ''}` : 'La data dell\'esame è passata: aggiornala nella Home.'}</p></div>${selettoreCorso()}</div>
    <table class="prog">${righe.map(({ l, k }) => {
      const st = lesStato(k), fatta = !!st.f, d = dOf[k];
      return `<tr class="${fatta ? 'fatta' : ''} ${d === 0 && !fatta ? 'oggi-r' : ''}">
        <td class="giorno ${d === 0 ? 'oggi-g' : ''}">${fatta ? '' : d != null ? etichettaGiorno(d) : ''}</td>
        <td class="n">${l.n}</td><td class="tit">${esc(l.t)}<div class="muted small">${l.H.length} concetti, ${l.nq} domande</div></td>
        <td class="stato">${fatta ? `<span class="pill ok">fatta ${st.s}%</span>` : st.l ? `<span class="pill ko">da rifare ${st.s}%</span>` : ''}</td>
        <td style="width:220px;text-align:right"><button class="btn mini" data-s="${k}">${fatta ? 'Ripassa' : 'Studia'}</button> <button class="btn mini piatto" data-p="${k}">Slide</button></td></tr>`;
    }).join('')}</table></div>`;
  attivaSelettore(m, () => vai('programma'));
  $$('[data-s]', m).forEach(b => b.onclick = () => vai('lezione', +b.dataset.s));
  $$('[data-p]', m).forEach(b => b.onclick = () => vai('dispense', c.lezioni[+b.dataset.p].s));
}

// ------------------------------------------------------------ LEZIONE GUIDATA
function sovrapposizione(a, b) {
  const parole = s => fold(s).match(/[a-z]{5,}/g) || [];
  const A = new Set(parole(a).map(w => w.slice(0, 6))); let n = 0;
  for (const w of new Set(parole(b).map(w => w.slice(0, 6)))) if (A.has(w)) n++;
  return n;
}
function lezione(m, k) {
  const cid = S.corso, c = C(), L = c.lezioni[k];
  const qs = c.chiuse.map((q, i) => i).filter(i => c.chiuse[i].les === k);
  const usate = new Set(), check = L.H.map(([t, x]) => {
    let best = -1, bs = 0;
    for (const i of qs) if (!usate.has(i)) { const q = c.chiuse[i]; const s = sovrapposizione(x, q.q + ' ' + q.o[q.c]) + 2 * sovrapposizione(t, q.q + ' ' + q.o[q.c]); if (s > bs) { bs = s; best = i; } }
    if (best >= 0 && bs >= 2) { usate.add(best); return best; } return -1;
  });
  const quiz = shuffle(qs.filter(i => !usate.has(i))).slice(0, 10);
  // sequenza dei passi: concetto, eventuale verifica, ..., trappole, quiz
  const passi = [];
  L.H.forEach((h, i) => { passi.push({ t: 'c', i }); if (check[i] >= 0) passi.push({ t: 'q', qi: check[i], v: true }); });
  if (L.T.length) passi.push({ t: 'tr' });
  quiz.forEach(qi => passi.push({ t: 'q', qi }));
  let pos = 0, ok = 0, tot = 0;
  const pan = divisa(m, cid, L.s);
  const mostra = () => {
    const p = passi[pos];
    const av = `<div class="avanz">${passi.map((x, i) => `<i class="${i < pos ? 'f' : i === pos ? 'c' : ''}"></i>`).join('')}</div>`;
    const testa = `<div class="testa"><div><div class="scheda-t">Lezione ${L.n} - ${esc(c.sigla)}</div><h3 style="margin:0">${esc(L.t)}</h3></div><button class="btn piatto mini" id="esci">Esci</button></div>`;
    if (!p) return fine();
    if (p.t === 'c') {
      const [t, x] = L.H[p.i];
      pan.innerHTML = `${testa}${av}<div class="concetto"><div class="scheda-t">Concetto ${p.i + 1} di ${L.H.length}</div><h2>${esc(t)}</h2><p class="lettura">${esc(x)}</p></div>
        <div class="azioni"><button class="btn primario" id="av">${passi[pos + 1]?.v ? 'Ho capito, verifica' : 'Avanti'}</button><button class="btn" id="ind" ${pos ? '' : 'disabled'}>Indietro</button><button class="btn piatto" id="sl">Slide della lezione</button></div>`;
      $('#av', pan).onclick = () => { pos++; mostra(); };
      $('#ind', pan).onclick = () => { do pos--; while (pos > 0 && passi[pos].t !== 'c'); mostra(); };
      $('#sl', pan).onclick = () => viewer.vai(L.s);
    } else if (p.t === 'tr') {
      pan.innerHTML = `${testa}${av}<h2>Occhio alle trappole del paniere</h2>${L.T.map(t => `<div class="trappola">${esc(t)}</div>`).join('')}
        <div class="azioni"><button class="btn primario" id="av">${quiz.length ? `Al quiz (${quiz.length} domande)` : 'Fine della lezione'}</button></div>`;
      $('#av', pan).onclick = () => { pos++; mostra(); };
    } else {
      domanda(pan, p.qi, { titolo: testa + av + `<div class="scheda-t">${p.v ? 'Hai capito? Una domanda del paniere su questo concetto' : `Quiz della lezione: domanda ${quiz.indexOf(p.qi) + 1} di ${quiz.length}`}</div>`,
        risposta: g => { tot++; if (g) ok++; }, avanti: () => { pos++; mostra(); } });
    }
    $('#esci', pan)?.addEventListener('click', () => vai('programma'));
  };
  const fine = () => {
    const pct = tot ? Math.round(ok * 100 / tot) : 100, st = Object.assign({ l: 0, f: 0, s: 0 }, S.les[cid][k]);
    const prima = !!st.f; st.l = 1; st.s = Math.max(st.s, pct); if (pct >= 70) st.f = 1; S.les[cid][k] = st; timbro(); salva();
    const nx = prossimaLezioneOggi();
    pan.innerHTML = `<div class="scheda-t">Lezione ${L.n}</div><h2 style="margin-top:4px">${esc(L.t)}</h2>
      ${tot ? `<div class="voto-grande" style="color:${pct >= 70 ? 'var(--ok)' : '#8a6d00'}">${pct}%</div><p class="muted">${ok} giuste su ${tot}</p>` : '<p>Scheda letta.</p>'}
      <p>${pct >= 70 ? (prima ? 'La lezione resta completata.' : 'Lezione completata. Le sue domande ora sono nel ripasso spaziato.') : 'Sotto il 70%: la lezione resta nel programma. Rileggi le schede o le slide e riprova.'}</p>
      <div class="azioni">${nx >= 0 && nx !== k ? `<button class="btn primario" id="nx">Prossima lezione di oggi</button>` : ''}
      ${pct < 70 ? `<button class="btn primario" id="rif">Rifai la lezione</button>` : `<button class="btn" id="rif">Rifai la lezione</button>`}
      <button class="btn" onclick="vai('programma')">Programma</button><button class="btn piatto" onclick="vai('home')">Home</button></div>`;
    $('#nx', pan)?.addEventListener('click', () => vai('lezione', nx));
    $('#rif', pan).onclick = () => vai('lezione', k);
  };
  mostra();
}

// una domanda chiusa nel pannello: opzioni in ordine casuale, spiegazione e slide collegata
function domanda(pan, qi, o = {}) {
  const c = C(), q = c.chiuse[qi], perm = shuffle([0, 1, 2, 3]);
  pan.innerHTML = `${o.titolo || ''}<div class="domanda">${esc(q.q)}</div>${imgs(q.img)}
    <div class="opz">${perm.map((oi, k) => `<button data-o="${oi}"><span class="lt">${'ABCD'[k]}</span><span>${esc(q.o[oi])}</span></button>`).join('')}</div><div class="dopo"></div>`;
  let fatto = false;
  const scegli = oi => {
    if (fatto) return; fatto = true;
    const giusta = oi === q.c;
    $$('.opz button', pan).forEach(b => { b.disabled = true; const v = +b.dataset.o; if (v === q.c) b.classList.add('giusta'); else if (v === oi) b.classList.add('sbagliata'); });
    valuta(qi, giusta); o.risposta?.(giusta);
    $('.dopo', pan).innerHTML = `<div class="spiega"><b class="${giusta ? 'ok' : 'ko'}">${giusta ? 'Giusto.' : 'Non è questa.'}</b> ${esc(q.e)}</div>
      <div class="azioni"><button class="btn primario" id="avq">Avanti</button>${q.page >= 0 ? `<button class="btn" id="slq">Vai alla slide (pag. ${q.page + 1})</button>` : ''}</div>`;
    $('#avq', pan).onclick = () => o.avanti?.();
    $('#slq', pan)?.addEventListener('click', () => { mostraSlide(); viewer?.vai(q.page); });
    if (q.page >= 0 && viewer && o.saltaSlide !== false) viewer.vai(q.page);
    $('#avq', pan).focus({ preventScroll: true });
    $('.dopo', pan).scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };
  $$('.opz button', pan).forEach(b => b.onclick = () => scegli(+b.dataset.o));
  pan.onkeydown = e => { const i = 'abcd1234'.indexOf(e.key.toLowerCase()); if (!fatto && i >= 0) scegli(perm[i % 4]); };
}

// ------------------------------------------------------------ RIPASSO
function ripasso(m) {
  const cid = S.corso; let n = 0, ok = 0, qi = prossimaDomanda();
  const q0 = C().chiuse[qi], pan = divisa(m, cid, q0.les >= 0 ? C().lezioni[q0.les].s : S.pag[cid]);
  const giro = () => {
    const q = C().chiuse[qi];   // prima della risposta la dispensa mostra l'inizio della lezione, non la slide con la risposta
    if (q.les >= 0) viewer.vai(C().lezioni[q.les].s);
    domanda(pan, qi, { titolo: `<div class="testa"><div><h3 style="margin:0">Ripasso - ${esc(C().nome)}</h3><div class="muted small">${n ? `${ok} giuste su ${n} in questa sessione` : 'Rispondi con un tocco o con A, B, C, D'} - da ripassare oggi: ${scadute()}</div></div>${selettoreCorso(1)}</div>`,
      risposta: g => { n++; if (g) ok++; }, avanti: () => { qi = prossimaDomanda(cid, qi); giro(); } });
    attivaSelettore(pan, () => vai('ripasso'));
    pan.tabIndex = -1; pan.focus();
  };
  giro();
}

// ------------------------------------------------------------ DOMANDE APERTE
const STOP = new Set(fold('della delle dello degli nella nelle sono come quando anche questo questa quale quali essere viene vengono ovvero perche tutti tutte ogni altri altre sempre molto dalla dalle sulla sulle allora quindi infatti oppure mentre')
  .split(' '));
function paroleChiave(s) { return [...new Set((fold(s).match(/[a-z0-9]{5,}/g) || []).filter(w => !STOP.has(w)).map(w => w.slice(0, 6)))]; }
function copertura(punti, risposta) {
  const R = new Set((fold(risposta).match(/[a-z0-9]{4,}/g) || []).map(w => w.slice(0, 6)));
  return punti.map(p => { const k = paroleChiave(p); if (!k.length) return true; const hit = k.filter(w => R.has(w)).length; return hit / k.length >= 0.34 || hit >= 3; });
}
function aperte(m, ai) {
  const cid = S.corso, c = C();
  if (ai == null) { const sv = S.aperte[cid]; const ord = c.aperte.map((a, i) => i).sort((a, b) => (sv[a] ?? -1) - (sv[b] ?? -1) || Math.random() - .5); ai = ord[0]; }
  const a = c.aperte[ai];
  const L = a.les >= 0 ? c.lezioni[a.les] : null;
  const pan = divisa(m, cid, L ? L.s : S.pag[cid]);
  pan.innerHTML = `<div class="testa"><div><h3 style="margin:0">Domande aperte - ${esc(c.nome)}</h3><div class="muted small">${L ? `Lezione ${L.n}: ${esc(L.t)}` : ''}</div></div>${selettoreCorso(1)}</div>
    <div class="domanda">${esc(a.q)}</div>${imgs(a.img)}
    <p class="muted small">Scrivi la risposta con la penna (Windows e la tastiera Samsung la trasformano in testo) o con la tastiera, poi confrontala con la risposta modello.</p>
    <textarea class="risposta" id="risp" placeholder="La tua risposta..."></textarea>
    <div class="azioni"><button class="btn primario" id="conf">Confronta con la risposta modello</button><button class="btn" id="altra">Un'altra domanda</button></div><div id="esito"></div>`;
  attivaSelettore(pan, () => vai('aperte'));
  $('#altra', pan).onclick = () => vai('aperte');
  $('#conf', pan).onclick = () => {
    const r = $('#risp', pan).value;
    let html;
    if (a.p.length) {
      const cov = copertura(a.p, r), n = cov.filter(Boolean).length;
      html = `<h2>Risposta modello</h2><p class="muted small">${r.trim() ? `Nella tua risposta ho ritrovato le parole chiave di ${n} punti su ${a.p.length}. È solo un aiuto: decidi tu se il concetto c'è.` : 'Scrivi una risposta per vedere quali punti hai toccato.'}</p>
        <ul class="punti">${a.p.map((p, i) => `<li class="${r.trim() ? (cov[i] ? 'si' : 'no') : 'neutro'}">${esc(p)}</li>`).join('')}</ul>`;
    } else html = `<h2>Risposta modello</h2><p>Per questa domanda il paniere non ha una risposta modello: confronta con la slide a sinistra (pagina ${a.page + 1}) e con le schede della lezione.</p>`;
    $('#esito', pan).innerHTML = html + `<h3 style="margin-top:16px">Quanti punti ti dai (0-3)?</h3><div class="voti">${[0, 1, 2, 3].map(v => `<button class="btn" data-v="${v}">${v}</button>`).join('')}</div>`;
    $$('[data-v]', pan).forEach(b => b.onclick = () => { S.aperte[cid][ai] = +b.dataset.v; timbro(); salva(); toast('Voto salvato'); vai('aperte'); });
    if (a.page >= 0) viewer.vai(a.page);
  };
}

// ------------------------------------------------------------ SIMULAZIONE D'ESAME
let EX = null;
function esame(m) {
  const cid = S.corso, c = C();
  if (!EX || EX.cid !== cid || EX.fase === 'fine') {
    m.innerHTML = `<div class="page"><div class="riga" style="justify-content:space-between"><div><h1>Simulazione d'esame</h1><p class="sub">Come all'esame: 24 domande chiuse e 2 aperte, 60 minuti. Le aperte valgono fino a 3 punti ciascuna.</p></div>${selettoreCorso()}</div>
      <div class="foglio"><h3>${esc(c.nome)}</h3><p class="muted">Durante la prova le slide restano chiuse. Alla consegna valuti le aperte con la risposta modello e rivedi gli errori con la slide accanto.</p>
      <div class="azioni"><button class="btn primario" id="via">Inizia la simulazione</button></div></div>
      ${S.esami.filter(e => e.c === cid).length ? `<h2>Simulazioni fatte</h2><div class="foglio">${S.esami.filter(e => e.c === cid).slice(-8).reverse().map(e => `<div class="riga" style="justify-content:space-between;padding:4px 0"><span>${etichettaGiorno(e.d - oggi())}</span><b>${e.v}/30</b></div>`).join('')}</div>` : ''}</div>`;
    attivaSelettore(m, () => { EX = null; vai('esame'); });
    $('#via', m).onclick = () => {
      const idx = shuffle(c.chiuse.map((q, i) => i)).slice(0, 24);
      const ap = shuffle(c.aperte.map((a, i) => i)).slice(0, 2);
      EX = { cid, q: idx.map(i => ({ i, perm: shuffle([0, 1, 2, 3]), r: -1 })), ap: ap.map(i => ({ i, t: '' })), cur: 0, t0: Date.now(), fase: 'prova' };
      vai('esame');
    };
    return;
  }
  if (EX.fase === 'prova') return esameProva(m);
  if (EX.fase === 'valuta') return esameValuta(m);
  return esameRisultato(m);
}
function esameProva(m) {
  const c = D[EX.cid], N = EX.q.length + EX.ap.length;
  m.innerHTML = `<div class="page" style="max-width:900px"><div class="riga" style="justify-content:space-between"><h1 style="font-size:24px">Simulazione - ${esc(c.nome)}</h1><span class="timer" id="tm"></span></div>
    <div class="navq" id="nq"></div><div class="foglio" id="qa"></div>
    <div class="azioni"><button class="btn" id="pr">Precedente</button><button class="btn" id="su">Successiva</button><span style="flex:1"></span><button class="btn giallo" id="cons">Consegna</button><button class="btn piatto" id="abb">Abbandona</button></div></div>`;
  const tick = () => { const rem = Math.max(0, 3600 - Math.floor((Date.now() - EX.t0) / 1000)); const t = $('#tm'); if (!t) return; t.textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`; t.classList.toggle('rosso', rem <= 600); if (!rem) consegna(); };
  timerEsame = setInterval(tick, 1000); tick();
  const disegna = () => {
    $('#nq', m).innerHTML = Array.from({ length: N }, (_, i) => `<button data-i="${i}" class="${(i < EX.q.length ? EX.q[i].r >= 0 : EX.ap[i - EX.q.length].t.trim()) ? 'risp' : ''} ${i === EX.cur ? 'qui' : ''}">${i < EX.q.length ? i + 1 : 'A' + (i - EX.q.length + 1)}</button>`).join('');
    $$('#nq button', m).forEach(b => b.onclick = () => { EX.cur = +b.dataset.i; disegna(); });
    const qa = $('#qa', m);
    if (EX.cur < EX.q.length) {
      const e = EX.q[EX.cur], q = c.chiuse[e.i];
      qa.innerHTML = `<div class="muted small">Domanda ${EX.cur + 1} di 24</div><div class="domanda">${esc(q.q)}</div>${imgs(q.img)}<div class="opz">${e.perm.map((oi, k) => `<button data-k="${k}" class="${e.r === k ? 'scelta' : ''}"><span class="lt">${'ABCD'[k]}</span><span>${esc(q.o[oi])}</span></button>`).join('')}</div>`;
      $$('.opz button', qa).forEach(b => b.onclick = () => { e.r = +b.dataset.k; disegna(); });
    } else {
      const e = EX.ap[EX.cur - EX.q.length], a = c.aperte[e.i];
      qa.innerHTML = `<div class="muted small">Domanda aperta ${EX.cur - EX.q.length + 1} di 2</div><div class="domanda">${esc(a.q)}</div>${imgs(a.img)}<textarea class="risposta" id="ta" placeholder="Scrivi a penna o con la tastiera...">${esc(e.t)}</textarea>`;
      $('#ta', qa).oninput = ev => { e.t = ev.target.value; };
      $('#ta', qa).onblur = () => disegna();
    }
  };
  const consegna = () => { clearInterval(timerEsame); EX.fase = 'valuta'; EX.vi = 0; vai('esame'); };
  $('#pr', m).onclick = () => { if (EX.cur > 0) { EX.cur--; disegna(); } };
  $('#su', m).onclick = () => { if (EX.cur < N - 1) { EX.cur++; disegna(); } };
  $('#cons', m).onclick = () => { const mancano = EX.q.filter(e => e.r < 0).length; if (confirm(mancano ? `Mancano ${mancano} risposte. Consegnare comunque?` : 'Consegnare la prova?')) consegna(); };
  $('#abb', m).onclick = () => { if (confirm('Abbandonare la simulazione? Le risposte andranno perse.')) { EX = null; vai('esame'); } };
  disegna();
}
function esameValuta(m) {
  const c = D[EX.cid], e = EX.ap[EX.vi], a = c.aperte[e.i];
  const pan = divisa(m, EX.cid, a.page >= 0 ? a.page : 0);
  const cov = a.p.length ? copertura(a.p, e.t) : [];
  pan.innerHTML = `<div class="scheda-t">Valutazione della domanda aperta ${EX.vi + 1} di 2</div><div class="domanda">${esc(a.q)}</div>
    <h3>La tua risposta</h3><div class="spiega" style="white-space:pre-wrap;font-family:var(--lettura)">${esc(e.t) || '<i>Nessuna risposta</i>'}</div>
    <h3 style="margin-top:16px">Risposta modello</h3>${a.p.length ? `<ul class="punti">${a.p.map((p, i) => `<li class="${e.t.trim() ? (cov[i] ? 'si' : 'no') : 'neutro'}">${esc(p)}</li>`).join('')}</ul>` : '<p class="muted">Il paniere non ha la risposta modello: confronta con la slide a sinistra.</p>'}
    <h3>Quanti punti ti dai (0-3)?</h3><div class="voti">${[0, 1, 2, 3].map(v => `<button class="btn" data-v="${v}">${v}</button>`).join('')}</div>`;
  $$('[data-v]', pan).forEach(b => b.onclick = () => { e.v = +b.dataset.v; S.aperte[EX.cid][e.i] = e.v; EX.vi++; if (EX.vi >= EX.ap.length) chiudiEsame(); vai('esame'); });
}
function chiudiEsame() {
  const c = D[EX.cid]; let ok = 0;
  EX.q.forEach(e => { const giusta = e.r >= 0 && e.perm[e.r] === c.chiuse[e.i].c; e.ok = giusta; if (giusta) ok++; valuta(e.i, giusta, EX.cid); });
  EX.ok = ok; EX.voto = ok + EX.ap.reduce((s, e) => s + (e.v || 0), 0);
  S.esami.push({ d: oggi(), c: EX.cid, v: EX.voto }); timbro(); salva(); EX.fase = 'ris'; EX.rev = 0;
}
function esameRisultato(m) {
  const c = D[EX.cid], err = EX.q.filter(e => !e.ok);
  if (EX.fase === 'ris' && EX.mostraErr && err.length) {
    const e = err[EX.rev], q = c.chiuse[e.i];
    const pan = divisa(m, EX.cid, q.page >= 0 ? q.page : 0);
    pan.innerHTML = `<div class="testa"><div class="scheda-t">Errore ${EX.rev + 1} di ${err.length}</div><button class="btn piatto mini" id="tor">Torna al risultato</button></div>
      <div class="domanda">${esc(q.q)}</div>${imgs(q.img)}
      <div class="opz">${[0, 1, 2, 3].map(oi => `<button disabled class="${oi === q.c ? 'giusta' : e.r >= 0 && e.perm[e.r] === oi ? 'sbagliata' : ''}"><span>${esc(q.o[oi])}</span></button>`).join('')}</div>
      <div class="spiega">${e.r < 0 ? '<b class="ko">Non hai risposto.</b> ' : ''}${esc(q.e)}</div>
      <div class="azioni"><button class="btn" id="pr" ${EX.rev ? '' : 'disabled'}>Precedente</button><button class="btn primario" id="su" ${EX.rev < err.length - 1 ? '' : 'disabled'}>Successivo</button></div>`;
    $('#tor', pan).onclick = () => { EX.mostraErr = false; vai('esame'); };
    $('#pr', pan).onclick = () => { EX.rev--; vai('esame'); };
    $('#su', pan).onclick = () => { EX.rev++; vai('esame'); };
    return;
  }
  m.innerHTML = `<div class="page" style="max-width:820px"><h1>Risultato della simulazione</h1><p class="sub">${esc(c.nome)}</p>
    <div class="foglio"><div class="voto-grande" style="color:${EX.voto >= 18 ? 'var(--ok)' : 'var(--ko)'}">${EX.voto}<span style="font-size:28px;color:var(--grafite-2)"> / 30</span></div>
    <p>${EX.voto >= 18 ? 'Superato.' : 'Non ancora sufficiente.'} Chiuse giuste ${EX.ok} su 24, aperte ${EX.ap.map(e => e.v || 0).join(' + ')}.</p>
    <p class="muted small">Le domande sbagliate tornano nel ripasso spaziato.</p>
    <div class="azioni">${err.length ? `<button class="btn primario" id="rev">Rivedi i ${err.length} errori con le slide</button>` : ''}<button class="btn" id="nuova">Nuova simulazione</button><button class="btn piatto" onclick="vai('home')">Home</button></div></div></div>`;
  $('#rev', m)?.addEventListener('click', () => { EX.mostraErr = true; EX.rev = 0; vai('esame'); });
  $('#nuova', m).onclick = () => { EX = null; vai('esame'); };
}

// ------------------------------------------------------------ DISPENSE (indice e ricerca)
function dispense(m, pagina) {
  const cid = S.corso, c = C();
  const pan = divisa(m, cid, pagina ?? S.pag[cid], { onPage: p => evidenzia(p) });
  pan.innerHTML = `<div class="testa"><h3 style="margin:0">Dispense</h3>${selettoreCorso(1)}</div>
    <div class="seg" style="margin:6px 0 14px"><button data-tab="indice" class="on">Indice</button><button data-tab="cerca">Cerca</button><button data-tab="note">Pagine con appunti</button></div>
    <div id="tabc"></div>`;
  attivaSelettore(pan, () => vai('dispense'));
  const T = window.TESTO[cid];
  const tabs = {
    indice() {
      $('#tabc', pan).innerHTML = `<ul class="risultati indice">${c.lezioni.map((l, k) => `<li data-p="${l.s}" data-k="${k}"><span class="n">${l.n}</span><span style="flex:1">${esc(l.t)}<div class="muted small">pagine ${l.s + 1}-${l.e + 1}${lesFatta(k) ? ' - completata' : ''}</div></span></li>`).join('')}</ul>`;
      $$('#tabc li', pan).forEach(li => li.onclick = () => viewer.vai(+li.dataset.p));
      evidenzia(viewer?.p ?? 0);
    },
    cerca() {
      $('#tabc', pan).innerHTML = `<form class="cerca"><input id="q" type="search" placeholder="Parola o frase, ad esempio GRAFCET o rapporto minimo" autocomplete="off"><button class="btn primario">Cerca</button></form><div id="res" class="muted small">La ricerca guarda il testo di tutte le ${T.length} pagine.</div>`;
      $('form', pan).onsubmit = e => {
        e.preventDefault(); const q = fold($('#q', pan).value.trim()); if (!q) return;
        const parole = q.split(/\s+/).filter(w => w.length >= 2), out = [];
        T.forEach((t, p) => { if (parole.every(w => t.includes(w))) out.push(p); });
        $('#res', pan).innerHTML = out.length ? `<p>${out.length} pagine trovate</p><ul class="risultati">${out.slice(0, 120).map(p => {
          const t = T[p], i = Math.max(0, t.indexOf(parole[0]) - 60), k = viewer.lezDiPagina(p), L = c.lezioni[k];
          const sn = esc(t.slice(i, i + 200)).replace(new RegExp(parole.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'), x => `<mark>${x}</mark>`);
          return `<li data-p="${p}"><b>Pagina ${p + 1}</b>${L ? ` - lezione ${L.n}: ${esc(L.t)}` : ''}<div class="small muted">...${sn}...</div></li>`;
        }).join('')}</ul>` : '<p>Nessuna pagina contiene tutte le parole cercate.</p>';
        $$('#res li', pan).forEach(li => li.onclick = () => viewer.vai(+li.dataset.p));
      };
      $('#q', pan).focus();
    },
    async note() {
      const all = await DB.all('ink'); const pagine = Object.keys(all).filter(k => k.startsWith(cid + ':')).map(k => +k.split(':')[1]).sort((a, b) => a - b);
      $('#tabc', pan).innerHTML = pagine.length ? `<ul class="risultati">${pagine.map(p => { const L = c.lezioni[viewer.lezDiPagina(p)]; return `<li data-p="${p}"><b>Pagina ${p + 1}</b>${L ? ` - lezione ${L.n}: ${esc(L.t)}` : ''}</li>`; }).join('')}</ul>` : '<p class="muted">Ancora nessun appunto. Scrivi sulle slide con la penna: le pagine annotate compariranno qui.</p>';
      $$('#tabc li', pan).forEach(li => li.onclick = () => viewer.vai(+li.dataset.p));
    },
  };
  function evidenzia(p) { const k = viewer?.lezDiPagina(p); $$('#tabc .indice li', pan).forEach(li => { li.style.background = +li.dataset.k === k ? 'var(--evid-chiaro)' : ''; }); }
  $$('[data-tab]', pan).forEach(b => b.onclick = () => { $$('[data-tab]', pan).forEach(x => x.classList.toggle('on', x === b)); tabs[b.dataset.tab](); });
  tabs.indice();
}

// ------------------------------------------------------------ PACCHETTO DATI, COPIE E UNIONE TRA DISPOSITIVI
function applicaDati(pk) { window.DATA = D = pk.DATA; window.TESTO = pk.TESTO; window.IMG = pk.img || {}; }
function unisciStato(L, R) {
  const out = Object.assign(statoVuoto(), L), V = statoVuoto();
  for (const cid of ['ro', 'ai']) {
    const rec = out.rec[cid] = Object.assign({}, L.rec?.[cid]);
    for (const [q, r] of Object.entries(R.rec?.[cid] || {})) {
      const l = rec[q]; if (!l) { rec[q] = r; continue; }
      const tl = l[3] || 0, tr = r[3] || 0;
      const v = (tr > tl || (tr === tl && r[1] > l[1])) ? r.slice() : l.slice(); v[2] = Math.max(l[2] || 0, r[2] || 0); rec[q] = v;
    }
    const les = out.les[cid] = Object.assign({}, L.les?.[cid]);
    for (const [k, r] of Object.entries(R.les?.[cid] || {})) { const l = les[k] || {}; const v = Object.assign({}, l); for (const f of Object.keys(r)) v[f] = typeof r[f] === 'number' || typeof r[f] === 'boolean' ? Math.max(+(l[f] || 0), +r[f]) : (r[f] ?? l[f]); les[k] = v; }
    if (!Object.keys(out.piano[cid] || {}).length) out.piano[cid] = R.piano?.[cid] || {};
    if (R.esame?.[cid]) out.esame[cid] = R.esame[cid];
    out.aperte[cid] = Object.assign({}, L.aperte?.[cid], R.aperte?.[cid]);
    const nu = out.nuove[cid] = Object.assign({}, L.nuove?.[cid]); for (const [g, n] of Object.entries(R.nuove?.[cid] || {})) nu[g] = Math.max(nu[g] || 0, n);
  }
  out.timbri = [...new Set([...(L.timbri || []), ...(R.timbri || [])])].sort((a, b) => a - b);
  const st = new Map(); for (const e of [...(L.storia || []), ...(R.storia || [])]) { const k = e.d + e.c, o = st.get(k); if (!o || e.v > o.v) st.set(k, e); } out.storia = [...st.values()].sort((a, b) => a.d - b.d);
  const es = new Map(); for (const e of [...(L.esami || []), ...(R.esami || [])]) es.set(JSON.stringify(e), e); out.esami = [...es.values()].sort((a, b) => a.d - b.d);
  for (const k of Object.keys(V)) if (out[k] == null) out[k] = V[k];
  return out;
}
async function unisciInk(ink, tempi) {
  const loc = await DB.all('ink'); tempi = tempi || {};
  for (const k of new Set([...Object.keys(ink || {}), ...Object.keys(tempi)])) {
    const r = ink?.[k], l = loc[k], tl = INKT[k] || 0, tr = tempi[k] || 0;
    if (tl && tr) { if (tr > tl) { r ? await DB.put('ink', k, r) : await DB.del('ink', k); INKT[k] = tr; } continue; }
    if (!r) continue;
    if (!l) { await DB.put('ink', k, r); if (tr) INKT[k] = tr; continue; }
    const visti = new Set(l.map(s => JSON.stringify(s))); const u = l.concat(r.filter(s => !visti.has(JSON.stringify(s))));
    await DB.put('ink', k, u); INKT[k] = Math.max(tl, tr, 1);
  }
  await DB.put('kv', 'inkT', INKT).catch(() => {});
}
// riconosce PDF delle dispense, pacchetto dati e copie di sicurezza; restituisce un messaggio
async function importaFile(f) {
  const testa = new Uint8Array(await f.slice(0, 5).arrayBuffer());
  const sig = String.fromCharCode(...testa);
  if (sig.startsWith('PK')) {
    const pdf = await pdfDaZip(f); if (!pdf.length) return `${f.name}: nello zip non ci sono PDF`;
    const msg = []; for (const x of pdf) msg.push(await importaFile(x)); return msg.join(' - ');
  }
  if (sig === '%PDF-') {
    let doc; try { doc = await apriPdf(f); } catch (e) { return `${f.name}: non riesco ad aprirlo come PDF (${erroreTesto(e)})`; }
    const np = doc.numPages; doc.destroy();
    const cid = np === PAGINE.ro ? 'ro' : np === PAGINE.ai ? 'ai' : /ro|ricerca/i.test(f.name) ? 'ro' : /ai|automaz/i.test(f.name) ? 'ai' : null;
    if (!cid) return `${f.name}: non riconosco la dispensa (${np} pagine)`;
    try { await DB.put('files', cid, f); } catch (e) { return `${f.name}: non riesco a salvarlo nel browser (${erroreTesto(e)})`; }
    // controllo che la copia salvata si legga davvero
    const salvato = await DB.get('files', cid).catch(() => null);
    try { if (!salvato || String.fromCharCode(...new Uint8Array(await salvato.slice(0, 5).arrayBuffer())) !== '%PDF-') throw new Error('copia salvata illeggibile'); } catch (e) { return `${f.name}: salvato male (${erroreTesto(e)})`; }
    delete docs[cid];
    return np !== PAGINE[cid] ? `Attenzione: ${f.name} ha ${np} pagine invece di ${PAGINE[cid]}, i collegamenti alle slide potrebbero non corrispondere` : `${NOMI[cid]}: dispensa caricata`;
  }
  let d; try { d = JSON.parse(await f.text()); } catch (e) { return `${f.name}: file non riconosciuto`; }
  if (d.tipo === 'studio-ecampus-dati') { await DB.put('kv', 'dati', d); applicaDati(d); return 'Domande e schede caricate'; }
  if (d.stato) {
    S = unisciStato(S, d.stato); salva(); await unisciInk(d.ink, d.inkT);
    return 'Copia unita: progressi e appunti dell\'altro dispositivo aggiunti a quelli di questo';
  }
  return `${f.name}: file non riconosciuto`;
}
async function fileCopia() {
  const nome = `studio-ecampus-${new Date().toISOString().slice(0, 10)}.json`;
  return new File([JSON.stringify({ app: 'studio-ecampus', stato: S, ink: await DB.all('ink'), inkT: INKT })], nome, { type: 'application/json' });
}

// ------------------------------------------------------------ BENVENUTO (versione web, prima del caricamento dei dati)
function benvenuto(m) {
  $('#app').classList.add('senza-dati');
  m.innerHTML = `<div class="page" style="max-width:760px"><h1>Studio eCampus</h1><p class="sub">Domande, schede e dispense non sono sul sito: restano solo su questo dispositivo. Caricali una volta sola.</p>
    <div class="foglio"><h3>Scegli i file</h3>
      <p class="muted small">Seleziona insieme, dalla cartella in cui li hai copiati: <b>StudioECampus_dati.json</b> (domande e schede), <b>RO_dispense.pdf</b> e <b>AI_dispense.pdf</b>. Puoi aggiungere anche una copia di sicurezza fatta su un altro dispositivo.</p>
      <label class="btn primario">Scegli i file<input type="file" id="ff" multiple hidden></label><ul id="esiti" class="risultati small"></ul>
      <div id="via" style="margin-top:12px"></div></div></div>`;
  $('#ff', m).onchange = async e => {
    for (const f of e.target.files) { const li = document.createElement('li'); li.textContent = `Leggo ${f.name}...`; $('#esiti', m).append(li); try { li.textContent = await importaFile(f); } catch (err) { li.textContent = `${f.name}: non riesco a leggerlo (${erroreTesto(err)})`; } }
    if (D) $('#via', m).innerHTML = `<button class="btn primario" id="entra">Inizia</button>`, $('#entra', m).onclick = () => { $('#app').classList.remove('senza-dati'); vai('home'); };
  };
}

// ------------------------------------------------------------ IMPOSTAZIONI
async function impostazioni(m) {
  const pres = { ro: !!(await DB.get('files', 'ro').catch(() => null)), ai: !!(await DB.get('files', 'ai').catch(() => null)) };
  m.innerHTML = `<div class="page" style="max-width:860px"><h1>Impostazioni</h1><p class="sub">Tutto resta su questo dispositivo, nel browser.</p>
    <div class="foglio"><h3>Dispense</h3>
      <p>Ricerca Operativa: ${pres.ro ? '<span class="pill ok">caricata</span>' : '<span class="pill ko">da caricare</span>'} &nbsp; Automazione Industriale: ${pres.ai ? '<span class="pill ok">caricata</span>' : '<span class="pill ko">da caricare</span>'}</p>
      <p class="muted small">Scegli i due PDF delle dispense (RO_dispense.pdf e AI_dispense.pdf). Vengono copiati nel browser una volta sola: poi i file si possono anche cancellare.${window.__DATI_WEB ? ' Qui puoi anche ricaricare il file StudioECampus_dati.json con domande e schede aggiornate.' : ''}</p>
      <label class="btn primario">Scegli i file<input type="file" id="pdf" multiple hidden></label> <span id="stato" class="muted small"></span></div>
    <div class="foglio" style="margin-top:14px"><h3>Copia di sicurezza e altri dispositivi</h3><p class="muted small">La copia contiene progressi e appunti a penna. Aprendola sull'altro dispositivo (Surface o Fold) con "Unisci una copia", i suoi progressi e appunti si aggiungono a quelli già presenti, senza cancellarli: per ogni domanda vale la risposta più recente, per ogni pagina gli appunti modificati per ultimi.</p>
      <div class="riga">${navigator.canShare ? '<button class="btn primario" id="cond">Invia la copia</button>' : ''}<button class="btn" id="exp">Salva la copia</button><label class="btn">Unisci una copia<input type="file" id="imp" hidden></label></div></div>
    <div class="foglio" style="margin-top:14px"><h3>Schermo intero</h3><p class="muted small">Nasconde le barre del browser. Sul Fold, con l'app installata, lo schermo intero è già attivo. Per uscire: Esc sul Surface, scorrimento dal bordo sul telefono.</p>
      <button class="btn" id="fs">${document.fullscreenElement ? 'Esci dallo schermo intero' : 'Passa a schermo intero'}</button></div>
    <div class="foglio" style="margin-top:14px"><h3>Azzera i progressi</h3><p class="muted small">Cancella ripasso, lezioni completate e simulazioni del corso scelto. Dispense e appunti restano.</p>
      <div class="riga">${selettoreCorso()}<button class="btn" id="az" style="border-color:var(--ko);color:var(--ko)">Azzera il corso scelto</button></div></div></div>`;
  attivaSelettore(m, () => vai('impostazioni'));
  $('#pdf', m).onchange = async e => {
    const st = $('#stato', m);
    for (const f of e.target.files) { st.textContent = `Leggo ${f.name}...`; try { const r = await importaFile(f); toast(r); st.textContent = r; } catch (err) { st.textContent = `${f.name}: non riesco a leggerlo (${erroreTesto(err)})`; } }
    if (schermata === 'impostazioni') { const r = st.textContent; await vai('impostazioni'); const s2 = $('#stato'); if (s2) s2.textContent = r; }
  };
  $('#exp', m).onclick = async () => { const f = await fileCopia(); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); };
  $('#cond', m)?.addEventListener('click', async () => {
    const f = await fileCopia();
    if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Copia Studio eCampus' }); } catch (e) {} }
    else $('#exp', m).click();
  });
  $('#imp', m).onchange = async e => { try { toast(await importaFile(e.target.files[0])); vai('home'); } catch (err) { toast('Il file non è una copia di Studio eCampus'); } };
  $('#fs', m).onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch (e) { toast('Il browser non permette lo schermo intero qui'); } vai('impostazioni'); };
  $('#az', m).onclick = () => {
    const cid = S.corso; if (!confirm(`Azzerare i progressi di ${NOMI[cid]}?`)) return;
    S.rec[cid] = {}; S.les[cid] = {}; S.piano[cid] = {}; S.aperte[cid] = {}; S.nuove[cid] = {}; S.esami = S.esami.filter(e => e.c !== cid); S.storia = S.storia.filter(e => e.c !== cid); salva(); toast('Progressi azzerati');
  };
}

// ------------------------------------------------------------ LABORATORI (elenco; i laboratori sono in labs.js)
function lab(m, id) {
  const L = window.LABS || [];
  if (id) { const l = L.find(x => x.id === id); m.innerHTML = `<div class="page lab"><div class="riga" style="justify-content:space-between"><div><h1>${esc(l.titolo)}</h1><p class="sub">${esc(l.sotto)}</p></div><button class="btn piatto" onclick="vai('lab')">Tutti i laboratori</button></div><div id="labc"></div></div>`; l.avvia($('#labc', m)); return; }
  const cid = S.corso;
  m.innerHTML = `<div class="page"><div class="riga" style="justify-content:space-between"><div><h1>Laboratori</h1><p class="sub">Gli esercizi tipici dell'esame da provare passo passo: scegli tu la mossa e l'app ti corregge.</p></div>${selettoreCorso()}</div>
    <div class="griglia g2">${L.filter(l => l.corso === cid).map(l => `<button class="tile" data-l="${l.id}"><b>${esc(l.titolo)}</b><span>${esc(l.desc)}</span></button>`).join('')}</div></div>`;
  attivaSelettore(m, () => vai('lab'));
  $$('[data-l]', m).forEach(b => b.onclick = () => vai('lab', b.dataset.l));
}

const SCHERMATE = { home, programma, lezione, ripasso, aperte, esame, dispense, impostazioni, lab };

// ------------------------------------------------------------ avvio
(async () => {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { await DB.open(); } catch (e) { toast('Archivio del browser non disponibile: i progressi non verranno salvati'); DB.get = async () => null; DB.put = async () => {}; DB.del = async () => {}; DB.all = async () => ({}); }
  await carica();
  $$('#rail .nav-b').forEach(b => b.onclick = () => vai(b.dataset.go));
  if (!D) { window.__DATI_WEB = true; const pk = await DB.get('kv', 'dati').catch(() => null); if (pk) applicaDati(pk); }
  if (!D) { benvenuto($('#main')); return; }
  vai('home');
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
})();
