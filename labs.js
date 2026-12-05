/* Laboratori interattivi: simplesso, metodo grafico, grafi (RO); scheduling, reti di Petri, PID (AI) */
'use strict';
(function () {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const lcm = (a, b) => a / gcd(a, b) * b;
function msg(el, t, tipo = '') { el.className = 'msg ' + tipo; el.innerHTML = t; }
function canvasPos(cv, e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
function hidpi(cv, w, h) { const d = window.devicePixelRatio || 1; cv.width = w * d; cv.height = h * d; cv.style.width = w + 'px'; const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); cv._s = d; return c; }
function posL(cv, e) { const r = cv.getBoundingClientRect(); const w = cv.width / cv._s, h = cv.height / cv._s; return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height]; }

// ------------------------------------------------------------ frazioni esatte per il simplesso
class F {
  constructor(n, d = 1) { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); this.n = n / g; this.d = d / g; }
  add(b) { return new F(this.n * b.d + b.n * this.d, this.d * b.d); }
  sub(b) { return new F(this.n * b.d - b.n * this.d, this.d * b.d); }
  mul(b) { return new F(this.n * b.n, this.d * b.d); }
  div(b) { return new F(this.n * b.d, this.d * b.n); }
  get v() { return this.n / this.d; }
  toString() { return this.d === 1 ? String(this.n) : `${this.n}/${this.d}`; }
}
const f = n => new F(n);

// ------------------------------------------------------------ SIMPLESSO
function simplesso(el) {
  let P, T, base, fase, colSel, nV, m, passi;
  el.innerHTML = `<div class="foglio"><div id="prob"></div><div class="riga" style="margin:10px 0"><button class="btn" id="nuovo">Nuovo problema</button><button class="btn" id="mio">Scrivi un problema</button></div>
    <div id="form" hidden></div>
    <p class="muted small">Forma del corso: problema di minimo con vincoli <= e termini noti >= 0; la base iniziale è quella delle variabili di slack. Riga dei costi ridotti in alto.</p>
    <div style="overflow:auto"><table class="tab" id="tab"></table></div><div id="m" class="msg"></div>
    <div class="riga"><button class="btn giallo" id="ott">La soluzione è ottima</button><button class="btn" id="ill">Il problema è illimitato</button><button class="btn piatto" id="sug">Suggerisci la mossa</button></div><div id="sol" class="muted" style="margin-top:10px"></div></div>`;
  const M = $('#m', el);
  function genera() {
    nV = rnd(2, 3); m = rnd(2, 3);
    const A = [], b = [], c = [];
    for (let j = 0; j < nV; j++) c.push(-rnd(1, 6));
    for (let i = 0; i < m; i++) { A.push([]); for (let j = 0; j < nV; j++) A[i].push(Math.random() < .2 ? 0 : rnd(1, 6)); b.push(rnd(4, 20)); }
    for (let j = 0; j < nV; j++) if (A.every(r => r[j] === 0)) A[rnd(0, m - 1)][j] = rnd(1, 4);
    carica({ A, b, c });
  }
  function carica(p) {
    P = p; nV = p.c.length; m = p.b.length; passi = 0;
    T = [p.c.map(f).concat(Array(m).fill(f(0)), [f(0)])];
    for (let i = 0; i < m; i++) T.push(p.A[i].map(f).concat(Array.from({ length: m }, (_, k) => f(k === i ? 1 : 0)), [f(p.b[i])]));
    base = Array.from({ length: m }, (_, i) => nV + i); fase = 'entra'; colSel = -1;
    const vn = j => j < nV ? `x${j + 1}` : `s${j - nV + 1}`;
    $('#prob', el).innerHTML = `<b>min</b> ${p.c.map((v, j) => `${j ? (v < 0 ? ' - ' : ' + ') : (v < 0 ? '-' : '')}${Math.abs(v)} x${j + 1}`).join('')}<br>` +
      p.A.map((r, i) => r.map((v, j) => `${j ? ' + ' : ''}${v} x${j + 1}`).join('') + ` <= ${p.b[i]}`).join('<br>') + `<br>x >= 0`;
    disegna(); msg(M, 'Scegli la variabile entrante: tocca un costo ridotto nella prima riga.');
    $('#sol', el).textContent = '';
    T.vn = vn;
  }
  function disegna() {
    const vn = j => j < nV ? `x${j + 1}` : `s${j - nV + 1}`, N = nV + m;
    let h = `<tr><th>base</th>${Array.from({ length: N }, (_, j) => `<th>${vn(j)}</th>`).join('')}<th>b</th>${colSel >= 0 ? '<th>rapporto</th>' : ''}</tr>`;
    h += `<tr><th>costi rid.</th>${T[0].slice(0, N).map((v, j) => `<td class="cl ${v.v < 0 ? 'neg' : ''} ${j === colSel ? 'colsel' : ''}" data-j="${j}">${v}</td>`).join('')}<td>${T[0][N]}</td>${colSel >= 0 ? '<td></td>' : ''}</tr>`;
    for (let i = 1; i <= m; i++) {
      const a = colSel >= 0 ? T[i][colSel] : null;
      h += `<tr data-i="${i}"><th>${vn(base[i - 1])}</th>${T[i].slice(0, N).map((v, j) => `<td class="${fase === 'esce' ? 'cl' : ''} ${j === colSel ? 'colsel' : ''}" data-i="${i}">${v}</td>`).join('')}<td class="${fase === 'esce' ? 'cl' : ''}" data-i="${i}">${T[i][N]}</td>${colSel >= 0 ? `<td>${a.v > 0 ? `${T[i][N]} / ${a} = ${T[i][N].div(a)}` : 'coeff. <= 0'}</td>` : ''}</tr>`;
    }
    $('#tab', el).innerHTML = h;
    const x = Array(nV).fill(f(0)); base.forEach((bj, i) => { if (bj < nV) x[bj] = T[i + 1][N]; });
    const z = x.reduce((s, xi, j) => s.add(xi.mul(f(P.c[j]))), f(0));
    $('#sol', el).innerHTML = `Soluzione di base corrente: x = (${x.join(', ')}), valore della funzione obiettivo = ${z}`;
  }
  function pivot(r, c) {
    const N = nV + m, pv = T[r][c];
    T[r] = T[r].map(v => v.div(pv));
    for (let i = 0; i <= m; i++) if (i !== r) { const k = T[i][c]; if (k.n) T[i] = T[i].map((v, j) => v.sub(k.mul(T[r][j]))); }
    base[r - 1] = c; passi++;
  }
  const negative = () => T[0].slice(0, nV + m).map((v, j) => [v, j]).filter(([v]) => v.v < 0);
  function minRapporto(c) { let best = -1, br = Infinity; for (let i = 1; i <= m; i++) if (T[i][c].v > 0) { const r = T[i][nV + m].div(T[i][c]).v; if (r < br - 1e-12) { br = r; best = i; } } return best; }
  function sceltaColonna(j) {
    if (fase !== 'entra') return;
    const v = T[0][j];
    if (v.v >= 0) { msg(M, `Il costo ridotto di ${T.vn(j)} è ${v}: non è negativo, farla entrare non migliora (problema di minimo).`, 'ko'); return; }
    colSel = j; fase = 'esce'; disegna();
    const bland = negative()[0][1];
    msg(M, `Entra ${T.vn(j)}.${bland !== j ? ` (Con la regola di Bland sarebbe entrata ${T.vn(bland)}, quella di indice minimo: va bene lo stesso.)` : ''} Ora scegli la riga che esce: tocca la riga con il rapporto minimo tra i coefficienti positivi.`, 'ok');
  }
  function sceltaRiga(i) {
    if (fase !== 'esce') return;
    const best = minRapporto(colSel);
    if (best < 0) { msg(M, 'Nessun coefficiente della colonna è positivo: il test del rapporto non trova righe. Cosa puoi concludere?', 'ko'); return; }
    const a = T[i][colSel];
    if (a.v <= 0) { msg(M, `Il coefficiente di quella riga è ${a}: per il test del rapporto contano solo i coefficienti positivi.`, 'ko'); return; }
    const ri = T[i][nV + m].div(a).v, rb = T[best][nV + m].div(T[best][colSel]).v;
    if (ri > rb + 1e-12) { msg(M, `Rapporto ${T[i][nV + m].div(a)}, ma c'è un rapporto più piccolo (${T[best][nV + m].div(T[best][colSel])}): uscirebbe una soluzione non ammissibile.`, 'ko'); return; }
    const esce = T.vn(base[i - 1]); pivot(i, colSel);
    const entra = T.vn(colSel); colSel = -1; fase = 'entra'; disegna();
    msg(M, `Pivot fatto: entra ${entra}, esce ${esce}. Controlla i nuovi costi ridotti.`, 'ok');
  }
  function ottima() {
    if (fase !== 'entra') { msg(M, 'Prima completa la scelta della riga che esce.', 'ko'); return; }
    if (negative().length) msg(M, `Non ancora: il costo ridotto di ${T.vn(negative()[0][1])} è negativo, quindi il criterio di ottimalità non è soddisfatto.`, 'ko');
    else { msg(M, `Esatto: tutti i costi ridotti sono >= 0, la soluzione è ottima (${passi} ${passi === 1 ? 'iterazione' : 'iterazioni'}).`, 'ok'); fase = 'fine'; }
  }
  function illimitato() {
    if (fase === 'esce' && minRapporto(colSel) < 0) { msg(M, `Esatto: ${T.vn(colSel)} ha costo ridotto negativo e la sua colonna non ha coefficienti positivi, può crescere all'infinito. Problema illimitato inferiormente.`, 'ok'); fase = 'fine'; }
    else msg(M, fase === 'esce' ? 'No: nella colonna scelta c\'è almeno un coefficiente positivo, quindi il rapporto minimo esiste.' : 'Scegli prima una variabile entrante: l\'illimitatezza si vede dalla sua colonna.', 'ko');
  }
  function suggerisci() {
    if (fase === 'fine') return;
    if (fase === 'entra') { const n = negative(); if (!n.length) { ottima(); return; } sceltaColonna(n[0][1]); return; }
    const r = minRapporto(colSel); if (r < 0) { illimitato(); return; } sceltaRiga(r);
  }
  el.addEventListener('click', e => {
    const td = e.target.closest('td.cl'); if (!td) return;
    if (td.dataset.j != null) sceltaColonna(+td.dataset.j); else if (td.dataset.i != null) sceltaRiga(+td.dataset.i);
  });
  $('#nuovo', el).onclick = genera; $('#ott', el).onclick = ottima; $('#ill', el).onclick = illimitato; $('#sug', el).onclick = suggerisci;
  $('#mio', el).onclick = () => {
    const fm = $('#form', el); fm.hidden = !fm.hidden; if (fm.hidden) return;
    const n = P.c.length, mm = P.b.length;
    fm.innerHTML = `<div class="campi foglio" style="margin:8px 0">Variabili <select id="fn">${[2, 3, 4].map(v => `<option ${v === n ? 'selected' : ''}>${v}</option>`).join('')}</select> vincoli <select id="fm">${[1, 2, 3, 4].map(v => `<option ${v === mm ? 'selected' : ''}>${v}</option>`).join('')}</select><div id="fc" style="margin-top:8px"></div><button class="btn primario mini" id="fok" style="margin-top:8px">Usa questo problema</button></div>`;
    const campi = () => {
      const N = +$('#fn', fm).value, MM = +$('#fm', fm).value;
      $('#fc', fm).innerHTML = `min ${Array.from({ length: N }, (_, j) => `<input data-c="${j}" value="${P.c[j] ?? -1}"> x${j + 1}`).join(' + ')}<br>` +
        Array.from({ length: MM }, (_, i) => Array.from({ length: N }, (_, j) => `<input data-a="${i},${j}" value="${P.A[i]?.[j] ?? 1}"> x${j + 1}`).join(' + ') + ` <= <input data-b="${i}" value="${P.b[i] ?? 10}">`).join('<br>');
    };
    campi(); $('#fn', fm).onchange = campi; $('#fm', fm).onchange = campi;
    $('#fok', fm).onclick = () => {
      const N = +$('#fn', fm).value, MM = +$('#fm', fm).value, num = s => parseInt(s, 10) || 0;
      const p = { c: Array.from({ length: N }, (_, j) => num($(`[data-c="${j}"]`, fm).value)), A: Array.from({ length: MM }, (_, i) => Array.from({ length: N }, (_, j) => num($(`[data-a="${i},${j}"]`, fm).value))), b: Array.from({ length: MM }, (_, i) => num($(`[data-b="${i}"]`, fm).value)) };
      if (p.b.some(v => v < 0)) { msg(M, 'I termini noti devono essere >= 0 perché la base delle slack sia ammissibile (altrimenti serve la Fase 1).', 'ko'); return; }
      fm.hidden = true; carica(p);
    };
  };
  genera();
}

// ------------------------------------------------------------ METODO GRAFICO
function grafico(el) {
  let P;
  el.innerHTML = `<div class="griglia g2"><div><canvas id="cv"></canvas><div class="riga small muted" style="margin-top:6px">Trasla la curva di livello: <input type="range" id="lv" min="0" max="100" value="30" style="flex:1"></div></div>
    <div class="foglio"><div id="pr"></div><div class="riga" style="margin:10px 0"><button class="btn" id="nuovo">Nuovo problema</button></div>
    <p class="muted small">Tocca il vertice che secondo te è ottimo. Il corso: si disegnano i vincoli, si individua la regione e si esaminano i vertici.</p>
    <div id="m" class="msg"></div><table class="tab" id="vt"></table></div></div>`;
  const cv = $('#cv', el), M = $('#m', el);
  let ctx, W = 520, H = 520, R, scala, verts = [], stato = '';
  function genera() {
    const tipo = Math.random() < .5 ? 'max' : 'min';
    const cons = [];
    if (tipo === 'max') { for (let i = 0; i < rnd(2, 3); i++) cons.push({ a: [rnd(1, 5), rnd(1, 5)], op: '<=', b: rnd(8, 24) }); }
    else { for (let i = 0; i < rnd(2, 3); i++) cons.push({ a: [rnd(1, 5), rnd(1, 5)], op: '>=', b: rnd(6, 20) }); if (Math.random() < .5) cons.push({ a: [1, 0], op: '<=', b: rnd(8, 14) }); }
    P = { tipo, c: [rnd(1, 6), rnd(1, 6)], cons };
    risolvi(); disegna();
  }
  const ok = (p, eps = 1e-7) => p[0] >= -eps && p[1] >= -eps && P.cons.every(k => { const s = k.a[0] * p[0] + k.a[1] * p[1]; return k.op === '<=' ? s <= k.b + eps : k.op === '>=' ? s >= k.b - eps : Math.abs(s - k.b) < 1e-6; });
  function risolvi() {
    const ints = P.cons.flatMap(k => [k.a[0] ? k.b / k.a[0] : 0, k.a[1] ? k.b / k.a[1] : 0]);
    R = Math.max(10, ...ints) * 1.25; const BIG = R * 8;
    const linee = P.cons.map(k => [k.a[0], k.a[1], k.b]).concat([[1, 0, 0], [0, 1, 0], [1, 0, BIG], [0, 1, BIG]]);
    const pts = [];
    for (let i = 0; i < linee.length; i++) for (let j = i + 1; j < linee.length; j++) {
      const [a1, b1, c1] = linee[i], [a2, b2, c2] = linee[j], det = a1 * b2 - a2 * b1; if (Math.abs(det) < 1e-9) continue;
      const p = [(c1 * b2 - c2 * b1) / det, (a1 * c2 - a2 * c1) / det];
      if (ok(p) && p[0] <= BIG + 1e-6 && p[1] <= BIG + 1e-6 && !pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) pts.push(p);
    }
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    pts.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
    P.poly = pts; P.BIG = BIG;
    verts = pts.filter(p => p[0] < BIG - 1e-6 && p[1] < BIG - 1e-6);
    if (verts.length && verts.length === pts.length) R = Math.max(6, ...verts.flat()) * 1.5;   // regione limitata: zoom sulla regione
    const fo = p => P.c[0] * p[0] + P.c[1] * p[1];
    if (!pts.length) { stato = 'vuoto'; return; }
    let best = pts[0]; for (const p of pts) if (P.tipo === 'max' ? fo(p) > fo(best) + 1e-9 : fo(p) < fo(best) - 1e-9) best = p;
    stato = best[0] >= BIG - 1e-6 || best[1] >= BIG - 1e-6 ? 'illimitato' : 'ottimo'; P.best = best;
    $('#pr', el).innerHTML = `<b>${P.tipo}</b> ${P.c[0]} x1 + ${P.c[1]} x2<br>${P.cons.map(k => `${k.a[0]} x1 + ${k.a[1]} x2 ${k.op} ${k.b}`).join('<br>')}<br>x1, x2 >= 0`;
    $('#vt', el).innerHTML = `<tr><th>vertice</th><th>x1</th><th>x2</th><th>f</th></tr>` + verts.map((p, i) => `<tr><td>${'ABCDEFGH'[i]}</td><td>${+p[0].toFixed(2)}</td><td>${+p[1].toFixed(2)}</td><td>${+fo(p).toFixed(2)}</td></tr>`).join('');
    msg(M, stato === 'vuoto' ? 'La regione ammissibile è vuota: il problema è inammissibile.' : 'Tocca il vertice ottimo sul grafico.');
  }
  const X = x => 40 + x * scala, Y = y => H - 40 - y * scala;
  function disegna() {
    ctx = hidpi(cv, W, H); scala = (W - 60) / R;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e2e9e7'; ctx.lineWidth = 1; ctx.fillStyle = '#5d656d'; ctx.font = '11px Segoe UI';
    const passo = Math.max(1, Math.round(R / 10));
    for (let v = 0; v <= R; v += passo) { ctx.beginPath(); ctx.moveTo(X(v), Y(0)); ctx.lineTo(X(v), Y(R)); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(R), Y(v)); ctx.stroke(); ctx.fillText(v, X(v) - 3, Y(0) + 14); if (v) ctx.fillText(v, 18, Y(v) + 4); }
    if (P.poly.length) { ctx.fillStyle = 'rgba(36,64,142,.14)'; ctx.beginPath(); P.poly.forEach((p, i) => { const x = X(Math.min(p[0], R * 1.5)), y = Y(Math.min(p[1], R * 1.5)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = '#2b2f33'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(R), Y(0)); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0), Y(R)); ctx.stroke();
    const colori = ['#b83227', '#2e7d4f', '#8a6d00', '#6b3fa0'];
    P.cons.forEach((k, i) => {
      ctx.strokeStyle = colori[i % 4]; ctx.lineWidth = 2; ctx.beginPath();
      if (Math.abs(k.a[1]) < 1e-9) { const x = k.b / k.a[0]; ctx.moveTo(X(x), Y(0)); ctx.lineTo(X(x), Y(R)); }
      else { const y0 = k.b / k.a[1], y1 = (k.b - k.a[0] * R) / k.a[1]; ctx.moveTo(X(0), Y(y0)); ctx.lineTo(X(R), Y(y1)); }
      ctx.stroke(); ctx.fillStyle = colori[i % 4]; ctx.font = '12px Segoe UI';
      const lx = Math.abs(k.a[1]) < 1e-9 ? k.b / k.a[0] : Math.min(R * .8, k.a[0] ? k.b / k.a[0] * .5 : R * .5), ly = Math.abs(k.a[1]) < 1e-9 ? R * .9 : (k.b - k.a[0] * lx) / k.a[1];
      ctx.fillText(`(${i + 1})`, X(lx) + 4, Y(ly) - 4);
    });
    // curva di livello
    const fo = p => P.c[0] * p[0] + P.c[1] * p[1], kmax = fo([R, R]), k = +$('#lv', el).value / 100 * kmax;
    ctx.strokeStyle = '#24408e'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), Y(k / P.c[1])); ctx.lineTo(X(k / P.c[0]), Y(0)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#24408e'; ctx.fillText(`f = ${k.toFixed(1)}`, X(k / P.c[0] / 2) + 6, Y(k / P.c[1] / 2) - 6);
    // gradiente
    const gx = P.c[0] / Math.hypot(...P.c) * 40, gy = P.c[1] / Math.hypot(...P.c) * 40;
    ctx.strokeStyle = '#24408e'; ctx.beginPath(); ctx.moveTo(X(R * .08), Y(R * .08)); ctx.lineTo(X(R * .08) + gx, Y(R * .08) - gy); ctx.stroke(); ctx.fillText('c', X(R * .08) + gx + 3, Y(R * .08) - gy);
    verts.forEach((p, i) => { ctx.fillStyle = '#2b2f33'; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 5, 0, 7); ctx.fill(); ctx.font = 'bold 13px Segoe UI'; ctx.fillText('ABCDEFGH'[i], X(p[0]) + 7, Y(p[1]) - 7); });
  }
  cv.addEventListener('pointerdown', e => {
    if (stato === 'vuoto') return;
    const [x, y] = posL(cv, e); let hit = -1;
    verts.forEach((p, i) => { if (Math.hypot(X(p[0]) - x, Y(p[1]) - y) < 18) hit = i; });
    if (hit < 0) { if (stato === 'illimitato') msg(M, 'Guarda la regione: è aperta nella direzione di miglioramento. Il problema è illimitato.', 'ok'); return; }
    const p = verts[hit], fo = q => P.c[0] * q[0] + P.c[1] * q[1];
    if (stato === 'illimitato') msg(M, `Il vertice ${'ABCDEFGH'[hit]} non è ottimo: la regione è illimitata nella direzione del gradiente${P.tipo === 'min' ? ' opposto' : ''}, quindi il problema è illimitato.`, 'ko');
    else if (Math.abs(fo(p) - fo(P.best)) < 1e-7) msg(M, `Giusto: il vertice ${'ABCDEFGH'[hit]} = (${+p[0].toFixed(2)}, ${+p[1].toFixed(2)}) è ottimo, valore ottimo ${+fo(p).toFixed(2)}.`, 'ok');
    else msg(M, `Il vertice ${'ABCDEFGH'[hit]} vale ${+fo(p).toFixed(2)}: esiste un vertice ${P.tipo === 'max' ? 'con valore maggiore' : 'con valore minore'}. Trasla la curva di livello per vederlo.`, 'ko');
  });
  $('#lv', el).oninput = disegna; $('#nuovo', el).onclick = genera;
  genera();
}

// ------------------------------------------------------------ GRAFI: Dijkstra, Prim, Kruskal
function grafi(el) {
  let G, alg = 'kruskal', seq, k, scelti;
  el.innerHTML = `<div class="griglia g2"><div><canvas id="cv"></canvas></div><div class="foglio">
    <div class="seg"><button data-a="kruskal" class="on">Kruskal</button><button data-a="prim">Prim</button><button data-a="dijkstra">Dijkstra</button></div>
    <div class="riga" style="margin:10px 0"><button class="btn" id="nuovo">Nuovo grafo</button><button class="btn piatto" id="sug">Mostra il prossimo passo</button></div>
    <div id="m" class="msg"></div><div id="st"></div></div></div>`;
  const cv = $('#cv', el), M = $('#m', el), W = 520, H = 460, N = 'abcdefg';
  function genera() {
    const n = rnd(6, 7), nodi = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 - Math.PI / 2; nodi.push([W / 2 + Math.cos(a) * 180 + rnd(-20, 20), H / 2 + Math.sin(a) * 170 + rnd(-20, 20)]); }
    const archi = [], c = new Set();
    const add = (u, v) => { const key = Math.min(u, v) + '-' + Math.max(u, v); if (u === v || c.has(key)) return; c.add(key); archi.push({ u, v, w: rnd(1, 9) }); };
    for (let i = 0; i < n; i++) add(i, (i + 1) % n);
    for (let t = 0; t < n; t++) add(rnd(0, n - 1), rnd(0, n - 1));
    G = { n, nodi, archi }; avvia();
  }
  function avvia() {
    k = 0; scelti = [];
    const { n, archi } = G;
    if (alg === 'kruskal') {
      const par = [...Array(n).keys()], fnd = x => par[x] === x ? x : (par[x] = fnd(par[x]));
      seq = []; [...archi].sort((a, b) => a.w - b.w).forEach(e => { const a = fnd(e.u), b = fnd(e.v); if (a !== b) { par[a] = b; seq.push(e); } });
      msg(M, 'Kruskal: tocca gli archi nell\'ordine in cui l\'algoritmo li aggiunge (peso crescente, scartando quelli che chiudono un ciclo).');
    } else if (alg === 'prim') {
      const inT = new Set([0]); seq = [];
      while (inT.size < n) { let best = null; for (const e of archi) { const a = inT.has(e.u), b = inT.has(e.v); if (a !== b && (!best || e.w < best.w)) best = e; } if (!best) break; seq.push(best); inT.add(best.u); inT.add(best.v); }
      msg(M, 'Prim da a: tocca a ogni passo l\'arco di peso minimo che collega l\'albero a un nodo nuovo.');
    } else {
      const d = Array(n).fill(Infinity), pr = Array(n).fill(-1), fatto = Array(n).fill(false); d[0] = 0; seq = [];
      for (let t = 0; t < n; t++) {
        let u = -1; for (let i = 0; i < n; i++) if (!fatto[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i; if (u < 0) break;
        fatto[u] = true; seq.push({ nodo: u, d: d[u], pr: pr[u] });
        for (const e of archi) { const v = e.u === u ? e.v : e.v === u ? e.u : -1; if (v >= 0 && !fatto[v] && d[u] + e.w < d[v]) { d[v] = d[u] + e.w; pr[v] = u; } }
      }
      msg(M, 'Dijkstra da a: tocca il nodo che l\'algoritmo rende definitivo a ogni passo (etichetta provvisoria minima; a parità, la lettera che viene prima).');
    }
    disegna(); stato();
  }
  function stato() {
    if (alg === 'dijkstra') {
      const d = Array(G.n).fill(Infinity); d[0] = 0; const fissi = scelti.map(s => s.nodo);
      for (const s of scelti) for (const e of G.archi) { const v = e.u === s.nodo ? e.v : e.v === s.nodo ? e.u : -1; if (v >= 0 && !fissi.includes(v)) d[v] = Math.min(d[v], s.d + e.w); }
      scelti.forEach(s => d[s.nodo] = s.d);
      $('#st', el).innerHTML = `<table class="tab" style="margin-top:8px"><tr><th>nodo</th>${[...Array(G.n).keys()].map(i => `<th>${N[i]}</th>`).join('')}</tr><tr><th>d</th>${d.map((v, i) => `<td style="${fissi.includes(i) ? 'font-weight:700;color:var(--ok)' : ''}">${v === Infinity ? '&infin;' : v}</td>`).join('')}</tr></table><p class="small muted">In verde le etichette definitive.</p>`;
    } else {
      const tot = scelti.reduce((s, e) => s + e.w, 0);
      $('#st', el).innerHTML = `<p>Archi scelti: ${scelti.map(e => `${N[e.u]}${N[e.v]} (${e.w})`).join(', ') || 'nessuno'}<br>Peso totale: <b>${tot}</b>${k >= seq.length ? ' - albero ricoprente di peso minimo completato' : ''}</p>`;
    }
  }
  function disegna() {
    const c = hidpi(cv, W, H); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const usato = e => scelti.includes(e) || (alg === 'dijkstra' && scelti.some(s => s.pr >= 0 && ((e.u === s.nodo && e.v === s.pr) || (e.v === s.nodo && e.u === s.pr))));
    for (const e of G.archi) {
      const [x1, y1] = G.nodi[e.u], [x2, y2] = G.nodi[e.v];
      c.strokeStyle = usato(e) ? '#24408e' : '#b8c3c1'; c.lineWidth = usato(e) ? 5 : 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; c.fillStyle = '#fff'; c.fillRect(mx - 10, my - 10, 20, 20); c.fillStyle = '#2b2f33'; c.font = 'bold 14px Segoe UI'; c.textAlign = 'center'; c.fillText(e.w, mx, my + 5);
    }
    G.nodi.forEach(([x, y], i) => {
      const fisso = alg === 'dijkstra' ? scelti.some(s => s.nodo === i) : scelti.some(e => e.u === i || e.v === i) || (alg === 'prim' && i === 0);
      c.fillStyle = fisso ? '#24408e' : '#fff'; c.strokeStyle = '#24408e'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill(); c.stroke();
      c.fillStyle = fisso ? '#fff' : '#24408e'; c.font = 'bold 16px Segoe UI'; c.textAlign = 'center'; c.fillText(N[i], x, y + 6);
    });
    c.textAlign = 'start';
  }
  const distSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  function prova(x) {
    if (k >= seq.length) { msg(M, 'Algoritmo terminato. Prova un altro grafo o un altro algoritmo.', 'ok'); return; }
    const att = seq[k];
    if (alg === 'dijkstra') {
      if (x.nodo === att.nodo || (scelti.every(s => s.nodo !== x.nodo) && x.d === att.d && x.nodo !== undefined && false)) { scelti.push(att); k++; msg(M, `Giusto: ${N[att.nodo]} diventa definitivo con d = ${att.d}${att.pr >= 0 ? ` (dal nodo ${N[att.pr]})` : ''}.`, 'ok'); }
      else msg(M, `No: tra i nodi non definitivi l'etichetta minima è quella di ${N[att.nodo]} (${att.d}).`, 'ko');
    } else {
      const e = x.arco;
      if (e === att || (e.w === att.w && valido(e))) { scelti.push(e); k++; if (e !== att) { seq = ricalcola(); } msg(M, `Giusto: ${N[e.u]}${N[e.v]} con peso ${e.w}.`, 'ok'); }
      else if (scelti.includes(e)) msg(M, 'Questo arco è già nell\'albero.', 'ko');
      else msg(M, alg === 'kruskal' ? (formaCiclo(e) ? `L'arco ${N[e.u]}${N[e.v]} chiuderebbe un ciclo: va scartato.` : `C'è un arco valido di peso minore: il prossimo ha peso ${att.w}.`) : (tocca(e) ? `C'è un arco più leggero che esce dall'albero: peso ${att.w}.` : `L'arco ${N[e.u]}${N[e.v]} non tocca l'albero corrente (Prim fa crescere un solo albero).`), 'ko');
    }
    disegna(); stato();
  }
  const comp = () => { const par = [...Array(G.n).keys()], fnd = x => par[x] === x ? x : (par[x] = fnd(par[x])); scelti.forEach(e => { par[fnd(e.u)] = fnd(e.v); }); return fnd; };
  const formaCiclo = e => { const fnd = comp(); return fnd(e.u) === fnd(e.v); };
  const inAlbero = () => { const s = new Set([0]); scelti.forEach(e => { s.add(e.u); s.add(e.v); }); return s; };
  const tocca = e => { const s = inAlbero(); return s.has(e.u) !== s.has(e.v); };
  const valido = e => !scelti.includes(e) && (alg === 'kruskal' ? !formaCiclo(e) : tocca(e));
  function ricalcola() { // dopo una scelta equivalente (stesso peso) si riallinea la sequenza attesa
    const prima = scelti.slice(); const salvaK = k; avviaDa(prima); k = salvaK; return seq;
  }
  function avviaDa(fissati) {
    const { n, archi } = G;
    if (alg === 'kruskal') { const par = [...Array(n).keys()], fnd = x => par[x] === x ? x : (par[x] = fnd(par[x])); fissati.forEach(e => { par[fnd(e.u)] = fnd(e.v); }); seq = fissati.slice(); [...archi].sort((a, b) => a.w - b.w).forEach(e => { if (fissati.includes(e)) return; const a = fnd(e.u), b = fnd(e.v); if (a !== b) { par[a] = b; seq.push(e); } }); }
    else { const inT = new Set([0]); fissati.forEach(e => { inT.add(e.u); inT.add(e.v); }); seq = fissati.slice(); while (inT.size < n) { let best = null; for (const e of archi) { const a = inT.has(e.u), b = inT.has(e.v); if (a !== b && (!best || e.w < best.w)) best = e; } if (!best) break; seq.push(best); inT.add(best.u); inT.add(best.v); } }
  }
  cv.addEventListener('pointerdown', e => {
    const p = posL(cv, e);
    if (alg === 'dijkstra') { const i = G.nodi.findIndex(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 24); if (i >= 0) prova({ nodo: i }); return; }
    let best = null, bd = 14; for (const a of G.archi) { const d = distSeg(p, G.nodi[a.u], G.nodi[a.v]); if (d < bd) { bd = d; best = a; } }
    if (best) prova({ arco: best });
  });
  $$('[data-a]', el).forEach(b => b.onclick = () => { alg = b.dataset.a; $$('[data-a]', el).forEach(x => x.classList.toggle('on', x === b)); avvia(); });
  $('#nuovo', el).onclick = genera;
  $('#sug', el).onclick = () => { if (k < seq.length) prova(alg === 'dijkstra' ? { nodo: seq[k].nodo } : { arco: seq[k] }); };
  genera();
}

// ------------------------------------------------------------ SCHEDULING RMPO / EDF
function scheduling(el) {
  let tasks;
  el.innerHTML = `<div class="foglio"><div class="riga"><div class="seg"><button data-a="rm" class="on">RMPO</button><button data-a="edf">EDF</button></div><button class="btn" id="nuovo">Nuovi task</button><button class="btn piatto" id="agg">Aggiungi task</button></div>
    <div id="tk" class="campi" style="margin:12px 0"></div><div id="test" class="msg"></div><div style="overflow:auto"><canvas id="cv"></canvas></div>
    <p class="muted small">Ipotesi del corso: task periodici indipendenti, deadline uguale al periodo, attivazione all'istante 0. Le frecce indicano le attivazioni, il rosso una deadline mancata.</p></div>`;
  let alg = 'rm';
  function genera() { const per = [4, 5, 6, 8, 10, 12, 15, 20]; const n = rnd(2, 3); tasks = []; for (let i = 0; i < n; i++) { const T = per[rnd(0, 7)]; tasks.push({ C: rnd(1, Math.max(1, Math.floor(T / 2))), T }); } aggiorna(); }
  function campi() {
    $('#tk', el).innerHTML = tasks.map((t, i) => `<span style="margin-right:18px">A${i + 1}: C <input type="number" min="1" data-c="${i}" value="${t.C}"> T <input type="number" min="1" data-t="${i}" value="${t.T}"> ${tasks.length > 1 ? `<button class="btn mini piatto" data-x="${i}">togli</button>` : ''}</span>`).join('');
    $$('[data-c],[data-t]', el).forEach(inp => inp.onchange = () => { const i = +(inp.dataset.c ?? inp.dataset.t); const v = Math.max(1, parseInt(inp.value, 10) || 1); if (inp.dataset.c != null) tasks[i].C = v; else tasks[i].T = v; aggiorna(); });
    $$('[data-x]', el).forEach(b => b.onclick = () => { tasks.splice(+b.dataset.x, 1); aggiorna(); });
  }
  function aggiorna() {
    campi();
    const n = tasks.length, U = tasks.reduce((s, t) => s + t.C / t.T, 0), lim = n * (Math.pow(2, 1 / n) - 1);
    let H = tasks.reduce((h, t) => lcm(h, t.T), 1); const Hd = Math.min(H, 120);
    // simulazione a unità di tempo
    const rem = tasks.map(() => 0), dl = tasks.map(() => 0), run = [], miss = [];
    for (let t = 0; t < Hd; t++) {
      tasks.forEach((k, i) => { if (t % k.T === 0) { if (rem[i] > 0) miss.push({ i, t }); rem[i] = k.C; dl[i] = t + k.T; } });
      let s = -1;
      tasks.forEach((k, i) => { if (rem[i] <= 0) return; if (s < 0) { s = i; return; } if (alg === 'rm' ? (k.T < tasks[s].T || (k.T === tasks[s].T && i < s)) : (dl[i] < dl[s] || (dl[i] === dl[s] && i < s))) s = i; });
      run.push(s); if (s >= 0) rem[s]--;
    }
    tasks.forEach((k, i) => { if (rem[i] > 0 && Hd === H) miss.push({ i, t: H }); });
    const v = alg === 'rm'
      ? (U > 1 ? `U = ${U.toFixed(3)} > 1: nessun algoritmo può schedularli.` : U <= lim ? `U = ${U.toFixed(3)} <= ${lim.toFixed(3)} = n(2^(1/n) - 1): il test di Liu e Layland garantisce la schedulabilità con RMPO.` : `U = ${U.toFixed(3)} è tra il limite ${lim.toFixed(3)} e 1: il test (sufficiente) non basta, decide il tracciamento.`)
      : (U <= 1 ? `U = ${U.toFixed(3)} <= 1: con EDF i task sono schedulabili (condizione necessaria e sufficiente).` : `U = ${U.toFixed(3)} > 1: non schedulabili con nessun algoritmo.`);
    msg($('#test', el), `${v}<br>Iperperiodo (major cycle, mcm dei periodi) = ${H}${H > Hd ? `, disegnati i primi ${Hd}` : ''}; minor cycle (MCD) = ${tasks.reduce((g, t) => gcd(g, t.T), 0)}. ${miss.length ? `<b style="color:var(--ko)">Deadline mancate: ${miss.length}</b> (prima: A${miss[0].i + 1} al tempo ${miss[0].t}).` : `<b style="color:var(--ok)">Nessuna deadline mancata.</b>`}`, miss.length ? 'ko' : 'ok');
    const u = Math.max(10, Math.min(60, 900 / Hd)), W = 60 + Hd * u + 20, Hh = 40 + n * 46 + 30;
    const cv = $('#cv', el), c = hidpi(cv, W, Hh); c.fillStyle = '#fff'; c.fillRect(0, 0, W, Hh);
    const col = ['#24408e', '#2e7d4f', '#8a6d00', '#6b3fa0'];
    tasks.forEach((k, i) => {
      const y = 30 + i * 46; c.fillStyle = '#2b2f33'; c.font = 'bold 13px Segoe UI'; c.fillText(`A${i + 1}`, 10, y + 22);
      c.strokeStyle = '#e2e9e7'; c.beginPath(); c.moveTo(60, y + 34); c.lineTo(60 + Hd * u, y + 34); c.stroke();
      run.forEach((s, t) => { if (s === i) { c.fillStyle = col[i % 4]; c.fillRect(60 + t * u, y + 12, u, 22); } });
      for (let t = 0; t <= Hd; t += k.T) { c.strokeStyle = '#2b2f33'; c.beginPath(); c.moveTo(60 + t * u, y + 34); c.lineTo(60 + t * u, y + 2); c.lineTo(60 + t * u - 4, y + 8); c.moveTo(60 + t * u, y + 2); c.lineTo(60 + t * u + 4, y + 8); c.stroke(); }
      miss.filter(x => x.i === i).forEach(x => { c.fillStyle = '#b83227'; c.beginPath(); c.arc(60 + x.t * u, y + 34, 6, 0, 7); c.fill(); });
    });
    c.fillStyle = '#5d656d'; c.font = '11px Segoe UI'; const passo = u < 16 ? 5 : 1;
    for (let t = 0; t <= Hd; t += passo) c.fillText(t, 60 + t * u - 3, Hh - 10);
  }
  $$('[data-a]', el).forEach(b => b.onclick = () => { alg = b.dataset.a; $$('[data-a]', el).forEach(x => x.classList.toggle('on', x === b)); aggiorna(); });
  $('#nuovo', el).onclick = genera; $('#agg', el).onclick = () => { if (tasks.length < 4) { tasks.push({ C: 1, T: 10 }); aggiorna(); } };
  genera();
}

// ------------------------------------------------------------ RETI DI PETRI
const RETI = {
  mutex: { nome: 'Mutua esclusione con semaforo', P: [['p1', 'A pronto', 80, 80, 1], ['p2', 'A in sezione critica', 80, 260, 0], ['S', 'semaforo (risorsa libera)', 260, 170, 1], ['p3', 'B pronto', 440, 80, 1], ['p4', 'B in sezione critica', 440, 260, 0]],
    T: [['t1', 'A entra', 150, 170], ['t2', 'A esce', 20, 170], ['t3', 'B entra', 370, 170], ['t4', 'B esce', 500, 170]],
    A: [['p1', 't1'], ['S', 't1'], ['t1', 'p2'], ['p2', 't2'], ['t2', 'p1'], ['t2', 'S'], ['p3', 't3'], ['S', 't3'], ['t3', 'p4'], ['p4', 't4'], ['t4', 'p3'], ['t4', 'S']] },
  prodcons: { nome: 'Produttore e consumatore con buffer di capacità 2', P: [['p1', 'produttore pronto', 70, 80, 1], ['p2', 'pezzo prodotto', 70, 260, 0], ['B', 'buffer', 260, 260, 0], ['L', 'posti liberi', 260, 80, 2], ['p3', 'consumatore pronto', 450, 80, 1], ['p4', 'consumatore lavora', 450, 260, 0]],
    T: [['t1', 'produce', 20, 170], ['t2', 'deposita', 165, 170], ['t3', 'preleva', 355, 170], ['t4', 'consuma', 500, 170]],
    A: [['p1', 't1'], ['t1', 'p2'], ['p2', 't2'], ['L', 't2'], ['t2', 'B'], ['t2', 'p1'], ['B', 't3'], ['p3', 't3'], ['t3', 'L'], ['t3', 'p4'], ['p4', 't4'], ['t4', 'p3']] },
  conflitto: { nome: 'Conflitto e sincronizzazione', P: [['p1', 'risorsa', 260, 60, 1], ['p2', 'lavoro A', 120, 200, 0], ['p3', 'lavoro B', 400, 200, 0], ['p4', 'fine', 260, 320, 0]],
    T: [['t1', 'scelta A', 160, 120], ['t2', 'scelta B', 360, 120], ['t3', 'fine A', 160, 270], ['t4', 'fine B', 360, 270], ['t5', 'ricomincia', 520, 190]],
    A: [['p1', 't1'], ['p1', 't2'], ['t1', 'p2'], ['t2', 'p3'], ['p2', 't3'], ['p3', 't4'], ['t3', 'p4'], ['t4', 'p4'], ['p4', 't5'], ['t5', 'p1']] },
};
function petri(el) {
  let R, x, storia;
  el.innerHTML = `<div class="riga" style="margin-bottom:10px"><select id="sel" class="btn">${Object.entries(RETI).map(([k, r]) => `<option value="${k}">${r.nome}</option>`).join('')}</select><button class="btn" id="rs">Marcatura iniziale</button><button class="btn piatto" id="rand">Scatto a caso</button></div>
    <div class="griglia g2"><div><canvas id="cv"></canvas><p class="muted small">Tocca una transizione abilitata (in giallo) per farla scattare: toglie un gettone da ogni posto di ingresso e ne aggiunge uno in ogni posto di uscita.</p></div><div class="foglio"><div id="info"></div></div></div>`;
  const cv = $('#cv', el), W = 560, H = 360;
  function carica(k) { R = RETI[k]; x = R.P.map(p => p[4]); storia = []; disegna(); }
  const ix = id => R.P.findIndex(p => p[0] === id), it = id => R.T.findIndex(t => t[0] === id);
  const I = () => R.T.map(t => R.P.map(p => R.A.some(a => a[0] === p[0] && a[1] === t[0]) ? 1 : 0));
  const O = () => R.T.map(t => R.P.map(p => R.A.some(a => a[0] === t[0] && a[1] === p[0]) ? 1 : 0));
  const abil = j => I()[j].every((w, i) => x[i] >= w);
  function scatta(j) { if (!abil(j)) return false; const i = I()[j], o = O()[j]; x = x.map((v, k) => v - i[k] + o[k]); storia.push(R.T[j][0]); disegna(); return true; }
  function disegna() {
    const c = hidpi(cv, W, H); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const pos = id => { const p = R.P.find(q => q[0] === id); if (p) return [p[2], p[3], 'p']; const t = R.T.find(q => q[0] === id); return [t[2], t[3], 't']; };
    c.strokeStyle = '#5d656d'; c.fillStyle = '#5d656d'; c.lineWidth = 1.5;
    for (const [a, b] of R.A) {
      const [x1, y1, k1] = pos(a), [x2, y2, k2] = pos(b), d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
      const sx = x1 + ux * (k1 === 'p' ? 22 : 10), sy = y1 + uy * (k1 === 'p' ? 22 : 18), ex = x2 - ux * (k2 === 'p' ? 22 : 10), ey = y2 - uy * (k2 === 'p' ? 22 : 18);
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
      c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex - ux * 9 - uy * 5, ey - uy * 9 + ux * 5); c.lineTo(ex - ux * 9 + uy * 5, ey - uy * 9 - ux * 5); c.fill();
    }
    R.P.forEach((p, i) => {
      c.fillStyle = '#fff'; c.strokeStyle = '#24408e'; c.lineWidth = 2; c.beginPath(); c.arc(p[2], p[3], 22, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#2b2f33'; const n = x[i];
      if (n <= 4) { const off = [[0, 0]], o2 = [[-6, 0], [6, 0]], o3 = [[-7, 5], [7, 5], [0, -7]], o4 = [[-6, -6], [6, -6], [-6, 6], [6, 6]]; ([[], off, o2, o3, o4][n]).forEach(([dx, dy]) => { c.beginPath(); c.arc(p[2] + dx, p[3] + dy, 4.5, 0, 7); c.fill(); }); }
      else { c.font = 'bold 15px Segoe UI'; c.textAlign = 'center'; c.fillText(n, p[2], p[3] + 5); }
      c.font = '12px Segoe UI'; c.textAlign = 'center'; c.fillStyle = '#24408e'; c.fillText(p[0], p[2], p[3] - 28); c.fillStyle = '#5d656d'; c.fillText(p[1], p[2], p[3] + 38);
    });
    R.T.forEach((t, j) => { const ab = abil(j); c.fillStyle = ab ? '#f2d544' : '#2b2f33'; c.strokeStyle = '#2b2f33'; c.fillRect(t[2] - 8, t[3] - 18, 16, 36); c.strokeRect(t[2] - 8, t[3] - 18, 16, 36); c.fillStyle = '#2b2f33'; c.font = '12px Segoe UI'; c.textAlign = 'center'; c.fillText(t[0], t[2], t[3] - 24); c.fillStyle = '#5d656d'; c.fillText(t[1], t[2], t[3] + 32); });
    c.textAlign = 'start';
    const Cm = R.P.map((p, i) => R.T.map((t, j) => O()[j][i] - I()[j][i]));
    const ab = R.T.filter((t, j) => abil(j)).map(t => t[0]);
    $('#info', el).innerHTML = `<h3>Marcatura x</h3><p style="font-family:var(--mono)">x = (${x.join(', ')})<br><span class="muted small">posti: ${R.P.map(p => p[0]).join(', ')}</span></p>
      <p>Transizioni abilitate: <b>${ab.join(', ') || 'nessuna: la rete è bloccata (deadlock)'}</b></p>
      <h3>Matrice di incidenza C = O - I</h3><table class="tab"><tr><th></th>${R.T.map(t => `<th>${t[0]}</th>`).join('')}</tr>${Cm.map((r, i) => `<tr><th>${R.P[i][0]}</th>${r.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>
      <p class="small muted" style="margin-top:8px">Righe = posti, colonne = transizioni. Dopo una sequenza di scatti con vettore delle occorrenze s: x = x0 + C s.</p>
      <p>Sequenza di scatti: ${storia.join(' ') || '-'}</p>`;
  }
  cv.addEventListener('pointerdown', e => { const [px, py] = posL(cv, e); const j = R.T.findIndex(t => Math.abs(px - t[2]) < 16 && Math.abs(py - t[3]) < 24); if (j >= 0 && !scatta(j)) { $('#info', el).insertAdjacentHTML('afterbegin', `<div class="msg ko">${R.T[j][0]} non è abilitata: manca almeno un gettone nei posti di ingresso.</div>`); } });
  $('#sel', el).onchange = e => carica(e.target.value); $('#rs', el).onclick = () => carica($('#sel', el).value);
  $('#rand', el).onclick = () => { const ab = R.T.map((t, j) => j).filter(abil); if (ab.length) scatta(ab[rnd(0, ab.length - 1)]); };
  carica('mutex');
}

// ------------------------------------------------------------ PID: risposta al gradino
function pid(el) {
  el.innerHTML = `<div class="griglia g2"><div><canvas id="cv"></canvas></div><div class="foglio">
    <p>Processo: G(s) = K / ((1 + tau s)(1 + tau' s)) con K = <input id="K" type="number" value="1" step="0.1" style="width:60px"> tau = <input id="t1" type="number" value="2" step="0.1" style="width:60px"> tau' = <input id="t2" type="number" value="0.5" step="0.1" style="width:60px"></p>
    ${[['Kp', 'guadagno proporzionale Kp', 0, 10, 2, .1], ['Ti', 'tempo integrale Ti (0 = niente integrale)', 0, 10, 2, .1], ['Td', 'tempo derivativo Td', 0, 2, 0, .02]].map(([id, l, a, b, v, s]) => `<label style="display:block;margin:8px 0">${l}: <b id="v${id}">${v}</b><input type="range" id="${id}" min="${a}" max="${b}" value="${v}" step="${s}" style="width:100%"></label>`).join('')}
    <div class="riga"><button class="btn" id="tar">Taratura delle slide (TI = tau', KP = TI / (2 K tau))</button></div>
    <div id="m" class="msg"></div></div></div>`;
  const cv = $('#cv', el), W = 520, H = 380;
  const val = id => parseFloat($('#' + id, el).value) || 0;
  function sim() {
    ['Kp', 'Ti', 'Td'].forEach(id => $('#v' + id, el).textContent = val(id));
    const K = val('K'), t1 = Math.max(.01, val('t1')), t2 = Math.max(.01, val('t2')), Kp = val('Kp'), Ti = val('Ti'), Td = val('Td');
    const dt = 0.005, Tend = Math.max(10, 6 * (t1 + t2)), N = Math.floor(Tend / dt);
    let x1 = 0, x2 = 0, I = 0, ePrev = 1, dF = 0; const y = [];
    for (let k = 0; k < N; k++) {
      const e = 1 - x2; I += e * dt;
      const der = (e - ePrev) / dt; dF += (der - dF) * Math.min(1, dt / Math.max(Td / 10, dt)); ePrev = e;
      let u = Kp * (e + (Ti > 0 ? I / Ti : 0) + Td * (k ? dF : 0)); u = Math.max(-50, Math.min(50, u));
      x1 += dt * (K * u - x1) / t1; x2 += dt * (x1 - x2) / t2;
      if (k % 4 === 0) y.push(x2);
      if (!isFinite(x2) || Math.abs(x2) > 1e3) break;
    }
    const tStep = dt * 4, ymax = Math.max(1.6, ...y.map(Math.abs).filter(isFinite).slice(0, 4000)) * 1.05;
    const c = hidpi(cv, W, H); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const X = t => 40 + t / Tend * (W - 60), Y = v => H - 30 - v / ymax * (H - 60);
    c.strokeStyle = '#e2e9e7'; c.fillStyle = '#5d656d'; c.font = '11px Segoe UI';
    for (let v = 0; v <= ymax; v += .25) { c.beginPath(); c.moveTo(40, Y(v)); c.lineTo(W - 20, Y(v)); c.stroke(); if (Math.abs(v % .5) < 1e-9) c.fillText(v.toFixed(1), 8, Y(v) + 4); }
    c.strokeStyle = '#2e7d4f'; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(40, Y(1)); c.lineTo(W - 20, Y(1)); c.stroke(); c.setLineDash([]);
    c.strokeStyle = '#24408e'; c.lineWidth = 2.5; c.beginPath(); y.forEach((v, i) => { const px = X(i * tStep), py = Y(Math.max(-ymax, Math.min(ymax, v))); i ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke();
    c.fillStyle = '#5d656d'; c.fillText('0', 36, H - 12); c.fillText(`t = ${Tend.toFixed(0)} s`, W - 70, H - 12);
    const fin = y[y.length - 1], over = Math.max(...y), err = 1 - fin;
    let ts = 0; for (let i = y.length - 1; i >= 0; i--) if (Math.abs(y[i] - fin) > 0.05 * Math.max(Math.abs(fin), .01)) { ts = (i + 1) * tStep; break; }
    msg($('#m', el), !isFinite(fin) || Math.abs(fin) > 100 ? 'Il sistema in anello chiuso è instabile: riduci Kp o Td, o aumenta Ti.' : `Valore a regime ${fin.toFixed(3)} (errore ${err.toFixed(3)}${Ti > 0 ? ': l\'azione integrale lo annulla' : ': senza integrale resta un errore'}). Sovraelongazione ${Math.max(0, (over - fin) / Math.max(Math.abs(fin), .01) * 100).toFixed(0)}%, assestamento al 5% in circa ${ts.toFixed(1)} s.`);
  }
  $$('input', el).forEach(i => i.oninput = sim);
  $('#tar', el).onclick = () => { const K = val('K'), t1 = val('t1'), t2 = val('t2'); $('#Ti', el).value = t2.toFixed(2); $('#Kp', el).value = (t2 / (2 * K * t1)).toFixed(2); $('#Td', el).value = 0; sim(); };
  sim();
}

window.LABS = [
  { id: 'simplesso', corso: 'ro', titolo: 'Simplesso passo passo', sotto: 'Scegli tu variabile entrante e riga uscente: l\'app controlla ogni mossa.', desc: 'Tabella con frazioni esatte, test del rapporto minimo, criteri di ottimalità e illimitatezza.', avvia: simplesso },
  { id: 'grafico', corso: 'ro', titolo: 'Metodo grafico', sotto: 'Problemi di PL in due variabili: regione ammissibile, vertici e curva di livello.', desc: 'Disegna i vincoli, trasla la curva di livello e tocca il vertice ottimo.', avvia: grafico },
  { id: 'grafi', corso: 'ro', titolo: 'Grafi: Kruskal, Prim, Dijkstra', sotto: 'Albero ricoprente di peso minimo e cammini minimi, un passo alla volta.', desc: 'Tocca l\'arco o il nodo che l\'algoritmo sceglie a ogni passo.', avvia: grafi },
  { id: 'scheduling', corso: 'ai', titolo: 'Scheduling RMPO ed EDF', sotto: 'Task periodici, fattore di utilizzazione e diagramma temporale.', desc: 'Test di Liu e Layland, iperperiodo, deadline mancate sul diagramma di Gantt.', avvia: scheduling },
  { id: 'petri', corso: 'ai', titolo: 'Reti di Petri', sotto: 'Fai scattare le transizioni e guarda come cambia la marcatura.', desc: 'Mutua esclusione con semaforo, produttore e consumatore, conflitto; matrice di incidenza.', avvia: petri },
  { id: 'pid', corso: 'ai', titolo: 'Regolatore PID', sotto: 'Risposta al gradino del processo K / ((1 + tau s)(1 + tau\' s)) con il PID.', desc: 'Muovi Kp, Ti e Td e osserva errore a regime, sovraelongazione e assestamento.', avvia: pid },
];
})();
