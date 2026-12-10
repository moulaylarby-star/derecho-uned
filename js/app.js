/* Derecho UNED 2027 — núcleo de la aplicación: estado, catálogo, plan, inicio, calendario, estadísticas, copias y ajustes. */
'use strict';

const ASIGS = [
  { id: 'td', nombre: 'Teoría del Derecho', ex: 'test' },
  { id: 'historia', nombre: 'Historia del Derecho Español', ex: 'comentario' },
  { id: 'tec', nombre: 'Teoría del Estado Constitucional', ex: 'mixto' },
  { id: 'fundamentos', nombre: 'Fundamentos Clásicos de la Democracia y la Administración', ex: 'comentario' },
  { id: 'civil', nombre: 'Derecho Civil I.1', ex: 'test' },
  { id: 'procesal', nombre: 'Introducción al Derecho Procesal', ex: 'desarrollo' }
];
const asigName = id => (ASIGS.find(a => a.id === id) || {}).nombre || id;

const S = { packs: {}, items: new Map(), progress: new Map(), cfg: null, cat: {}, logsToday: [] };
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const view = () => $('#view');

/* ---------- Carga ---------- */
async function boot() {
  try { await DB.open(); } catch (e) { view().innerHTML = `<div class="card bad"><h2>No puedo abrir el almacenamiento</h2><p>${U.esc(e.message)}</p></div>`; return; }
  for (const p of await DB.all('packs')) { S.packs[p.asig] = p; buildCatalog(p); }
  for (const it of await DB.all('items')) S.items.set(it.id, it);
  for (const p of await DB.all('progress')) S.progress.set(p.id, p);
  S.cfg = Object.assign({}, Cal.DEFAULTS, await DB.setting('cfg', {}));
  S.ui = Object.assign({ tema: 'auto', letra: 100, voz: 1, vozNombre: '' }, await DB.setting('ui', {}));
  applyUI();
  await Sync.boot();
  window.addEventListener('hashchange', route);
  document.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', () => { if (document.hidden) Timer.flush(); });
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(ok => { S.persist = ok; });
}
function applyUI() {
  const r = document.documentElement;
  if (S.ui.tema === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.ui.tema);
  r.style.setProperty('--fs', (S.ui.letra / 100).toFixed(2));
}
async function saveItem(it) { S.items.set(it.id, it); await DB.put('items', it); }
async function saveProgress(p) { S.progress.set(p.id, p); await DB.put('progress', p); }
async function log(entry) { entry.day = U.today(); entry.ts = Date.now(); await DB.put('logs', entry); }

/* ---------- Temporizador de estudio (horas ≠ dominio) ---------- */
const Timer = {
  asig: null, start: 0,
  begin(asig, kind) { this.flush(); this.asig = asig; this.kind = kind; this.start = Date.now(); },
  async flush() {
    if (!this.asig || !this.start) return;
    const ms = Math.min(Date.now() - this.start, 45 * 60e3); this.start = Date.now();
    if (ms > 15e3) await log({ t: 'tiempo', asig: this.asig, kind: this.kind, ms });
  },
  stop() { this.flush(); this.asig = null; this.start = 0; }
};

/* ---------- Catálogo de unidades repasables, generado del paquete ---------- */
function buildCatalog(p) {
  const c = []; const A = p.asig;
  for (const t of p.temas) {
    t.apartados.forEach((ap, ai) => {
      let di = 0;
      for (const b of ap.bloques) if (b.t === 'def') c.push({ id: `${A}:def:${t.n}:${ap.id}:${di++}`, asig: A, kind: 'def', tema: t.n, ap: ap.id, term: b.term, model: b.manual, llano: b.llano, ref: ap.ref });
    });
    t.autoeval.forEach((q, i) => c.push({ id: `${A}:ae:${t.n}:${i}`, asig: A, kind: 'ae', tema: t.n, q: q.q, model: q.orientacion, ref: q.ref }));
    t.test.forEach((q, i) => c.push({ id: `${A}:test:${t.n}:${i}`, asig: A, kind: 'test', tema: t.n, q }));
  }
  (p.glosario || []).forEach((g, i) => c.push({ id: `${A}:glo:${i}`, asig: A, kind: 'glo', tema: g.tema, term: g.t, model: g.d, art: !!g.articulo }));
  (p.latin || []).forEach((l, i) => c.push({ id: `${A}:lat:${i}`, asig: A, kind: 'lat', tema: l.temas[0], temas: l.temas, lat: l }));
  S.cat[A] = c;
}
const catById = id => { const a = id.split(':')[0]; return (S.cat[a] || []).find(x => x.id === id); };
const apKey = (a, t, ap) => `ap:${a}:${t}:${ap}`;
const apStudied = (a, t, ap) => !!(S.progress.get(apKey(a, t, ap)) || {}).estudiado;
const examAps = tm => tm.apartados.filter(ap => ap.examen !== 'no' && ap.fuente !== 'externo');
function temaStudiedPct(a, t) { const tm = S.packs[a] && S.packs[a].temas.find(x => x.n === +t); if (!tm) return 0; const aps = examAps(tm); const n = aps.length; return n ? aps.filter(ap => apStudied(a, t, ap.id)).length / n : 0; }
/* Una unidad entra en el repaso cuando has estudiado su apartado (o su tema, si no tiene apartado). Los test solo entran si los fallas. */
function unlocked(u) {
  if (u.kind === 'test') return S.items.has(u.id);
  if (u.kind === 'def') return apStudied(u.asig, u.tema, u.ap);
  if (u.kind === 'lat') return u.temas.length ? u.temas.some(t => temaStudiedPct(u.asig, t) > 0) : S.packs[u.asig].temas.some(t => temaStudiedPct(u.asig, t.n) > 0);
  if (u.kind === 'glo' && !u.tema) return S.packs[u.asig].temas.some(t => temaStudiedPct(u.asig, t.n) > 0);
  return temaStudiedPct(u.asig, u.tema) >= 0.5;
}

/* ---------- Cola del día ---------- */
function dayType(d) { return Cal.type(d || U.today(), S.cfg); }
function caps() { const t = dayType(); return t === 'noche' || t === 'salida' || t === 'examen' ? { rev: 25, nuevos: 5 } : { rev: 90, nuevos: 20 }; }
async function reviewsDoneToday() { const l = await DB.all('logs'); const d = U.today(); return l.filter(x => x.day === d && x.t === 'resp'); }
function queue(asig, opts = {}) {
  const day = U.today(); const list = asig ? (S.cat[asig] || []) : Object.values(S.cat).flat();
  const due = [], nuevos = [];
  for (const u of list) {
    if (opts.kinds && !opts.kinds.includes(u.kind)) continue;
    const it = S.items.get(u.id);
    if (it && it.reps) { if (SRS.isDue(it, day)) due.push({ u, it, w: (SRS.status(it) === 'debil' ? -1000 : 0) + U.diffDays(day, it.due) }); }
    else if (u.kind !== 'test' && unlocked(u)) nuevos.push({ u });
  }
  due.sort((a, b) => a.w - b.w);
  nuevos.sort((a, b) => a.u.tema - b.u.tema);
  return { due, nuevos };
}

/* ---------- Indicador de preparación (resultados demostrados, no horas) ---------- */
async function prep(asig) {
  const p = S.packs[asig]; if (!p) return null;
  const logs = (await DB.all('logs')).filter(l => l.asig === asig);
  const concepts = S.cat[asig].filter(u => ['def', 'glo', 'lat', 'ae'].includes(u.kind));
  const mastered = concepts.filter(u => SRS.mastered(S.items.get(u.id))).length;
  const aps = p.temas.flatMap(t => examAps(t).map(a => [t.n, a.id]));
  const studied = aps.filter(([t, a]) => apStudied(asig, t, a)).length;
  const tests = logs.filter(l => l.t === 'test').slice(-80);
  const acc = tests.length ? tests.filter(l => l.ok).length / tests.length : null;
  const sims = (await DB.all('sims')).filter(s => s.asig === asig).sort((a, b) => a.fecha < b.fecha ? -1 : 1).slice(-3);
  const simAvg = sims.length ? sims.reduce((s, x) => s + x.nota, 0) / sims.length : null;
  const ms = logs.filter(l => l.t === 'tiempo').reduce((s, l) => s + l.ms, 0);
  const parts = { cobertura: aps.length ? studied / aps.length : 0, dominio: concepts.length ? mastered / concepts.length : 0, test: acc, simulacro: simAvg === null ? null : simAvg / 10 };
  const score = 0.15 * parts.cobertura + 0.4 * parts.dominio + 0.2 * (acc ?? 0) + 0.25 * (parts.simulacro ?? 0);
  return { score, parts, mastered, concepts: concepts.length, studied, aps: aps.length, tests: tests.length, sims: sims.length, horas: ms / 36e5 };
}

/* ---------- Plan diario ---------- */
function examOf(asig) { return S.cfg.examenes.find(e => e.asig === asig); }
function freeDaysUntil(day, limit) { let n = 0; for (let d = day; d < limit; d = U.addDays(d, 1)) { const t = dayType(d); if (t === 'libre' || t === 'vacaciones') n++; } return n; }
function planFor(day) {
  const t = dayType(day); const min = Cal.budget(t); const tasks = [];
  const loaded = ASIGS.filter(a => S.packs[a.id]);
  if (t === 'examen') {
    const ex = S.cfg.examenes.filter(e => e.d === day);
    ex.forEach(e => tasks.push({ min: 0, txt: `Examen de ${asigName(e.asig)} a las ${e.h}`, act: '' }));
    tasks.push({ min: 20, txt: 'Repaso ligero de lo débil. Nada nuevo.', act: '#repaso' });
    return { t, min, tasks };
  }
  // Lectura pendiente repartida entre los días libres que quedan hasta 10 días antes de cada examen.
  const lect = [];
  for (const a of loaded) {
    const p = S.packs[a.id]; const ex = examOf(a.id);
    const pend = p.temas.flatMap(tm => examAps(tm).filter(ap => !apStudied(a.id, tm.n, ap.id)).map(ap => ({ tema: tm.n, ap })));
    if (!pend.length) continue;
    const limit = ex ? U.addDays(ex.d, -10) : U.addDays(day, 30);
    const fd = Math.max(1, freeDaysUntil(day, limit));
    lect.push({ a, pend, porDia: Math.min(8, Math.ceil(pend.length / fd)), urg: pend.length / fd });
  }
  lect.sort((x, y) => y.urg - x.urg);
  const q = queue(); const c = caps(); const nRev = Math.min(q.due.length, c.rev); const nNew = Math.min(q.nuevos.length, c.nuevos);
  if (t === 'libre' || t === 'vacaciones') {
    if (lect[0]) { const L = lect[0]; const first = L.pend[0]; tasks.push({ min: 90, txt: `Lectura: ${asigName(L.a.id)}, ${L.porDia} apartado${L.porDia > 1 ? 's' : ''} desde el tema ${first.tema} («${first.ap.titulo}»)`, act: `#tema/${L.a.id}/${first.tema}/${first.ap.id}` }); }
    tasks.push({ min: 45, txt: `Repaso espaciado: ${nRev} pendientes y ${nNew} nuevas`, act: '#repaso' });
    tasks.push({ min: 45, txt: 'Práctica: terminología y latín, y un bloque de test o un simulacro', act: '#terminologia' });
  } else {
    tasks.push({ min: 15, txt: `Repaso breve: hasta ${Math.min(nRev + nNew, 20)} tarjetas`, act: '#repaso' });
    tasks.push({ min: 10, txt: 'Trayecto: escucha el tema por donde ibas', act: '#trayecto' });
  }
  if (!loaded.length) tasks.unshift({ min: 0, txt: 'Importa el paquete de la primera asignatura', act: '#copias' });
  return { t, min, tasks, lect };
}

/* ---------- Router ---------- */
function route() {
  const km = location.hash.match(/^#k=([A-Za-z0-9_-]{20,})/);
  if (km) { history.replaceState(null, '', location.pathname + '#inicio'); Sync.unlock(km[1]).then(route); return; }
  S.rt = (S.rt || 0) + 1; Timer.stop(); if (window.TTS) TTS.stop();
  const h = (location.hash || '#inicio').slice(1).split('/');
  $$('nav.bar a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + h[0] || (h[0] === 'tema' && a.getAttribute('href') === '#asignaturas')));
  const r = {
    inicio: vInicio, asignaturas: vAsignaturas, asig: () => vAsig(h[1]), tema: () => vTema(h[1], +h[2], h[3], h[4]),
    repaso: () => vRepaso(h[1]), terminologia: () => vTermino(h[1], h[2]), latin: () => vLatin(h[1]), simulacro: () => vSimulacro(h[1]),
    respuestas: () => vRespuestas(h[1], h[2]), caso: () => vCaso(h[1], h[2]), simdes: () => SimDes.show(), trayecto: vTrayecto, calendario: vCalendario, estadisticas: vStats, copias: vCopias,
    ajustes: vAjustes, videoteca: () => vVideoteca(h[1], h[2]), mas: vMas
  }[h[0]] || vInicio;
  window.scrollTo(0, 0);
  Promise.resolve(r()).catch(e => { console.error(e); view().innerHTML = `<div class="card bad"><h2>Algo ha fallado</h2><p>${U.esc(e.message)}</p></div>`; });
}
function onClick(e) {
  const l = e.target.closest('a[href^="#"]'); if (l && l.getAttribute('href') === location.hash) { e.preventDefault(); route(); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const fn = Acts[b.dataset.act]; if (fn) { e.preventDefault(); fn(b, e); }
}
const Acts = {};

/* ---------- Diálogos propios (sin alert/confirm) ---------- */
function dialog(html, buttons) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="sheet" role="dialog">${html}<div class="row end">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${U.esc(b.t)}</button>`).join('')}</div></div>`;
    d.addEventListener('click', ev => { const x = ev.target.closest('[data-i]'); if (x) { const val = buttons[+x.dataset.i].v; const inp = $('input', d); d.remove(); res(val === '__input' ? (inp ? inp.value : '') : val); } });
    document.body.appendChild(d); const i = $('input', d); if (i) i.focus();
  });
}
const toast = msg => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); };

/* ---------- Inicio ---------- */
async function vInicio() {
  const tok = S.rt;
  const d = U.today(); const plan = planFor(d); const q = queue();
  const pos = S.progress.get('pos');
  const preps = await Promise.all(ASIGS.map(a => prep(a.id)));
  const exams = S.cfg.examenes.filter(e => e.d).slice().sort((a, b) => (a.d + a.h) < (b.d + b.h) ? -1 : 1);
  const nextDays = [1, 2, 3, 4, 5, 6, 7].map(i => U.addDays(d, i));
  const upcoming = nextDays.map(x => [x, [...S.items.values()].filter(it => it.due === x).length]);
  const errs = {}; (await DB.all('logs')).filter(l => l.t === 'resp' && l.e).slice(-200).forEach(l => errs[l.e] = (errs[l.e] || 0) + 1);
  const topErr = Object.entries(errs).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const weak = [...S.items.values()].filter(it => SRS.status(it) === 'debil').slice(0, 5).map(it => catById(it.id)).filter(Boolean);
  if (tok !== S.rt) return; view().innerHTML = `
  <header class="hero">
    <p class="kicker">${U.esc(U.fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' }))} · ${Cal.label(plan.t)}</p>
    <h1>Hoy: ${plan.min} minutos</h1>
    <button id="instalar" class="btn primary big" data-act="instalar" ${S.installEvt ? '' : 'hidden'}>Instalar la app en el móvil</button>
    ${!Object.keys(S.packs).length ? `<section class="card"><h2>Desbloquea el temario</h2><p>Pega aquí la clave (o el enlace entero) que te pasó Claude y pulsa <b>Desbloquear</b>.</p><input id="clave" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Pega aquí la clave"><button class="btn primary big" data-act="desbloquear">Desbloquear</button></section>` : ''}
    ${pos ? `<a class="btn primary big" href="#tema/${pos.asig}/${pos.tema}/${pos.ap}">Continuar: ${U.esc(asigName(pos.asig))}, tema ${pos.tema}</a>` : ''}
  </header>
  <section class="card"><h2>Tareas del día</h2><ol class="tasks">${plan.tasks.map(t => `<li>${t.act ? `<a href="${t.act}">` : ''}<span class="min">${t.min ? t.min + ' min' : ''}</span>${U.esc(t.txt)}${t.act ? '</a>' : ''}</li>`).join('')}</ol>
    ${plan.t === 'noche' || plan.t === 'salida' ? '<p class="muted small">Semana de noches: carga mínima. Si hoy no puedes, no pasa nada: la app reparte lo pendiente entre los próximos días libres, sin amontonarlo en uno.</p>' : '<p class="muted small">Si pierdes una sesión, mañana la lectura pendiente se recalcula sobre los días libres que quedan; no se acumula.</p>'}
  </section>
  <section class="card"><h2>Exámenes ${S.cfg.examenesProvisional ? '<span class="tag warn">provisional</span>' : ''}</h2>
    <div class="exams">${exams.map(e => { const n = U.diffDays(d, e.d); return `<div class="ex"><b>${n >= 0 ? n : '—'}</b><span>días</span><small>${U.esc(asigName(e.asig))}<br>${U.esc(U.fmtDay(e.d))} · ${e.h}</small></div>`; }).join('')}</div>
    ${S.cfg.examenesProvisional ? '<p class="muted small">Fechas provisionales: la UNED publica el calendario definitivo antes de la convocatoria.</p>' : ''}
  </section>
  <section class="card"><h2>Preparación demostrada</h2>
    ${ASIGS.map((a, i) => { const p = preps[i]; return `<a class="prep" href="#asig/${a.id}"><span>${U.esc(a.nombre)}</span>${p ? `<span class="meter"><i style="width:${Math.round(p.score * 100)}%"></i></span><b>${Math.round(p.score * 100)} %</b>` : '<span class="muted small">sin contenido todavía</span>'}</a>`; }).join('')}
    <p class="muted small">Se calcula con lo que has demostrado: conceptos dominados en días distintos, test y simulacros. Las horas no cuentan.</p>
  </section>
  <section class="card two">
    <div><h2>Repaso de hoy</h2><p class="big">${q.due.length} <small>pendientes</small> · ${q.nuevos.length} <small>nuevas disponibles</small></p><a class="btn" href="#repaso">Empezar repaso</a></div>
    <div><h3>Próximos 7 días</h3><div class="spark">${upcoming.map(([x, n]) => `<span title="${x}"><i style="height:${Math.min(100, n * 4)}%"></i><em>${U.fmtDay(x, { weekday: 'narrow' })}</em></span>`).join('')}</div></div>
  </section>
  <section class="card"><h2>Temas pendientes</h2>${(() => { const dud = [...S.progress.values()].filter(x => x.comprendido === 'dudas' && x.id.startsWith('ap:')).slice(0, 6); const pend = ASIGS.filter(a => S.packs[a.id]).map(a => { const t = S.packs[a.id].temas.find(t => temaStudiedPct(a.id, t.n) < 1); return t ? `<li><a href="#tema/${a.id}/${t.n}">${U.esc(asigName(a.id))}: tema ${t.n}, ${U.esc(t.titulo)}</a> <small class="muted">${Math.round(temaStudiedPct(a.id, t.n) * 100)} %</small></li>` : ''; }).join('');
      return (pend ? `<ul class="plain">${pend}</ul>` : '<p class="muted">Nada pendiente.</p>') + (dud.length ? `<h3>Apartados con dudas</h3><ul class="plain">${dud.map(x => { const [, a, t, ap] = x.id.split(':'); return `<li><a href="#tema/${a}/${t}/${ap}">Tema ${t}, apartado ${U.esc(ap)}</a></li>`; }).join('')}</ul>` : ''); })()}</section>
  <section class="card"><h2>Errores prioritarios</h2>
    ${topErr.length ? `<ul class="plain">${topErr.map(([k, n]) => `<li>${U.esc((SRS.ERRORS.find(x => x[0] === k) || [0, k])[1])}: <b>${n}</b></li>`).join('')}</ul>` : '<p class="muted">Aún no hay errores registrados.</p>'}
    ${weak.length ? `<h3>Conceptos débiles</h3><ul class="plain">${weak.map(u => `<li>${U.esc(u.term || (u.lat && u.lat.loc) || u.q || '')} <small class="muted">· tema ${u.tema}</small></li>`).join('')}</ul>` : ''}
  </section>`;
}

/* ---------- Asignaturas ---------- */
const unlockBox = () => Object.keys(S.packs).length ? '' : `<section class="card"><h2>Desbloquea el temario</h2><p>Pega aquí la clave que te pasó Claude y pulsa <b>Desbloquear</b>.</p><input id="clave" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Pega aquí la clave"><button class="btn primary big" data-act="desbloquear">Desbloquear</button></section>`;
function vAsignaturas() {
  view().innerHTML = `${unlockBox()}<h1>Asignaturas</h1>${ASIGS.map(a => { const p = S.packs[a.id]; const ex = examOf(a.id);
    return `<a class="card link" href="#asig/${a.id}"><h2>${U.esc(a.nombre)}</h2><p class="muted">${p ? `${p.temas.length} temas · ${U.esc(p.fuente.estado)}` : 'Contenido pendiente de importar'}${ex ? ` · examen ${U.fmtDay(ex.d)} ${ex.h}` : ''}</p></a>`; }).join('')}`;
}
async function vAsig(id) {
  const tok = S.rt;
  const p = S.packs[id]; const a = ASIGS.find(x => x.id === id);
  if (!p) { if (tok !== S.rt) return; view().innerHTML = `<a class="back" href="#asignaturas">‹ Asignaturas</a><h1>${U.esc(a.nombre)}</h1><div class="card"><p>El temario de esta asignatura todavía no está cargado en la app.</p><p class="muted">Se incorporará en la etapa 6 con la misma estructura que Teoría del Derecho. Cuando tengas el paquete, impórtalo desde <a href="#copias">Copias y paquetes</a>.</p></div>`; return; }
  const pr = await prep(id);
  if (tok !== S.rt) return; view().innerHTML = `<a class="back" href="#asignaturas">‹ Asignaturas</a><h1>${U.esc(p.nombre)}</h1>
  <p class="muted small">${U.esc(p.fuente.manual)}</p>
  <div class="row wrap">
    <a class="btn" href="#repaso/${id}">Repaso</a><a class="btn" href="#terminologia/${id}">Terminología</a><a class="btn" href="#latin/${id}">Latín</a>
    <a class="btn" href="#simulacro/${id}">Simulacro</a><a class="btn" href="#respuestas/${id}">Respuestas</a><a class="btn" href="#videoteca/${id}">Tutorías</a>
  </div>
  <section class="card"><h2>Preparación: ${Math.round(pr.score * 100)} %</h2>
   <dl class="kv"><dt>Apartados estudiados</dt><dd>${pr.studied} de ${pr.aps}</dd><dt>Conceptos dominados</dt><dd>${pr.mastered} de ${pr.concepts}</dd>
   <dt>Acierto en test (últimos ${pr.tests})</dt><dd>${pr.parts.test === null ? '—' : Math.round(pr.parts.test * 100) + ' %'}</dd><dt>Simulacros</dt><dd>${pr.sims ? (pr.parts.simulacro * 10).toFixed(1) + ' de media' : '—'}</dd><dt>Horas registradas</dt><dd>${pr.horas.toFixed(1)}</dd></dl></section>
  <h2>Temario</h2>
  ${p.temas.map(t => { const pct = Math.round(temaStudiedPct(id, t.n) * 100); return `<a class="card link tema" href="#tema/${id}/${t.n}"><span class="num">${t.n}</span><div><h3>${U.esc(t.titulo)}</h3><p class="muted small">${U.esc(t.paginas)} · ${examAps(t).length} apartados${examAps(t).length ? '' : ' · <b>no entra en examen</b>'}</p><span class="meter"><i style="width:${pct}%"></i></span></div><b>${pct} %</b></a>`; }).join('')}`;
}

/* ---------- Calendario ---------- */
function vCalendario() {
  const d = U.today(); const days = Array.from({ length: 28 }, (_, i) => U.addDays(d, i));
  view().innerHTML = `<h1>Calendario</h1>
  <p class="muted">${S.cfg.cicloInicio ? `Ciclo de 7 noches (de jueves a miércoles) y 7 libres, desde el ${U.fmtDay(S.cfg.cicloInicio, { day: 'numeric', month: 'long' })}.` : 'Sin turno configurado.'} Vacaciones: ${S.cfg.vacaciones.map(v => U.fmtDay(v[0], { day: 'numeric', month: 'short' }) + '–' + U.fmtDay(v[1], { day: 'numeric', month: 'short' })).join(', ')}. Se cambia en <a href="#ajustes">Ajustes</a>.</p>
  <ol class="cal">${days.map(x => { const pl = planFor(x); return `<li class="${pl.t}"><div class="when"><b>${U.esc(U.fmtDay(x, { weekday: 'short' }))}</b><span>${U.parseDay(x).getDate()}</span></div><div><p class="what">${Cal.label(pl.t)} · ${pl.min} min</p><p class="muted small">${U.esc(pl.tasks.map(t => t.txt).join(' · '))}</p></div></li>`; }).join('')}</ol>`;
}

/* ---------- Estadísticas ---------- */
async function vStats() {
  const tok = S.rt;
  const logs = await DB.all('logs'); const sims = await DB.all('sims');
  const errs = {}; logs.filter(l => l.e).forEach(l => errs[l.e] = (errs[l.e] || 0) + 1);
  const blocks = [];
  for (const a of ASIGS) {
    const p = S.packs[a.id]; if (!p) continue; const pr = await prep(a.id);
    const rows = p.temas.map(t => {
      const us = S.cat[a.id].filter(u => u.tema === t.n && u.kind !== 'test');
      const m = us.filter(u => SRS.mastered(S.items.get(u.id))).length;
      const tl = logs.filter(l => l.t === 'test' && l.asig === a.id && l.tema === t.n);
      const acc = tl.length ? Math.round(100 * tl.filter(l => l.ok).length / tl.length) + ' %' : '—';
      return `<tr><td>${t.n}. ${U.esc(t.titulo)}</td><td class="r">${Math.round(temaStudiedPct(a.id, t.n) * 100)} %</td><td class="r">${m}/${us.length}</td><td class="r">${acc}</td></tr>`;
    }).join('');
    const ss = sims.filter(s => s.asig === a.id).sort((x, y) => x.fecha < y.fecha ? -1 : 1);
    blocks.push(`<section class="card"><h2>${U.esc(a.nombre)}</h2><p>Preparación demostrada <b>${Math.round(pr.score * 100)} %</b> · horas registradas <b>${pr.horas.toFixed(1)}</b></p>
      <div class="scroll"><table><thead><tr><th>Tema</th><th class="r">Estudiado</th><th class="r">Dominado</th><th class="r">Test</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3>Simulacros</h3>${ss.length ? `<ul class="plain">${ss.map(s => `<li>${U.esc(U.fmtDay(s.fecha.slice(0, 10)))}: <b>${s.nota.toFixed(2)}</b> ${s.mixto ? `(test ${s.partes[0].toFixed(1)} + desarrollo ${s.partes[1].toFixed(1)}${s.nota === 0 ? ', NO APTO' : ''})` : s.desarrollo ? '(autoevaluación con rúbrica, desarrollo)' : `(${s.aciertos} bien, ${s.fallos} mal, ${s.blancos} en blanco)`}</li>`).join('')}</ul>` : '<p class="muted">Ninguno todavía.</p>'}</section>`);
  }
  if (tok !== S.rt) return; view().innerHTML = `<h1>Estadísticas</h1>${blocks.join('') || '<p class="muted">Importa una asignatura para ver datos.</p>'}
   <section class="card"><h2>Tipos de error</h2>${Object.keys(errs).length ? `<ul class="plain">${SRS.ERRORS.filter(e => errs[e[0]]).map(e => `<li>${e[1]}: <b>${errs[e[0]]}</b></li>`).join('')}</ul>` : '<p class="muted">Aún no hay errores registrados.</p>'}</section>`;
}

/* ---------- Copias de seguridad y paquetes ---------- */
async function vCopias() {
  const tok = S.rt;
  let est = ''; try { const e = await navigator.storage.estimate(); est = `${(e.usage / 1048576).toFixed(1)} MB usados`; } catch { }
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  if (tok !== S.rt) return; view().innerHTML = `<h1>Copias y paquetes</h1>
  <section class="card"><h2>Paquetes de asignatura</h2>
   <p>El temario se descarga cifrado y se desbloquea con el enlace personal que te pasó Claude. Queda guardado dentro del móvil y se actualiza solo cuando haya asignaturas nuevas.</p>
   <ul class="plain">${ASIGS.map(a => `<li>${S.packs[a.id] ? '✓' : '·'} ${U.esc(a.nombre)} ${S.packs[a.id] ? `<small class="muted">(importado ${U.esc(U.fmtDay(S.packs[a.id].importado.slice(0, 10)))})</small>` : ''}</li>`).join('')}</ul>
   ${Object.keys(S.packs).length ? '' : '<input id="clave" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Pega aquí la clave"><button class="btn primary" data-act="desbloquear">Desbloquear temario</button>'}
   <label class="btn file">Importar paquete desde archivo (.json)<input type="file" accept=".json,application/json" id="inPack" hidden></label></section>
  <section class="card"><h2>Copia de seguridad de tu progreso</h2>
   <label class="check"><input type="checkbox" id="cpPacks"> Incluir también el temario (archivo más grande)</label>
   <label class="field">Contraseña para cifrarla (opcional)<input type="password" id="cpPass" autocomplete="new-password"></label>
   <button class="btn primary" data-act="exportar">Descargar copia</button>
   <p class="muted small">Guárdala fuera del móvil (Drive, correo). Si la cifras y olvidas la contraseña, no se puede recuperar.</p>
   <h3>Restaurar</h3><label class="btn file">Elegir copia (.json)<input type="file" accept=".json,application/json" id="inCopy" hidden></label>
   <p class="muted small">Restaurar sustituye el progreso actual por el de la copia.</p></section>
  <section class="card"><h2>Almacenamiento</h2><p>${est}. ${persisted ? 'El navegador ha marcado los datos como persistentes: no los borrará por falta de espacio.' : 'El navegador aún no ha marcado los datos como persistentes. Suele hacerlo cuando la app está instalada en la pantalla de inicio. Haz copias.'}</p></section>`;
  $('#inPack').onchange = ev => importPackFile(ev.target.files[0]);
  $('#inCopy').onchange = ev => restoreFile(ev.target.files[0]);
}
async function installPack(p, version) {
  if (p.formato !== 'derecho-uned-paquete' || !p.asig || !Array.isArray(p.temas)) throw new Error('Este archivo no es un paquete de asignatura.');
  p.importado = new Date().toISOString(); if (version) p.versionPaquete = version;
  if (p.perfil && !(await DB.get('settings', 'cfg'))) { S.cfg = Object.assign({}, Cal.DEFAULTS, p.perfil); await DB.setSetting('cfg', S.cfg); }
  else if (p.perfil && p.perfil.examenes && S.cfg && S.cfg.examenesProvisional) {
    /* Fechas provisionales sin tocar a mano → se sustituyen por las del calendario oficial que trae el paquete. */
    const VIEJAS = ['civil|2027-01-25|11:30', 'historia|2027-01-25|16:00', 'fundamentos|2027-01-26|18:30', 'td|2027-01-27|11:30', 'tec|2027-01-28|18:30', 'procesal|2027-01-29|16:00'];
    const mias = (S.cfg.examenes || []).map(e => `${e.asig}|${e.d}|${e.h}`);
    if (mias.length && mias.every(x => VIEJAS.includes(x))) { S.cfg.examenes = p.perfil.examenes; S.cfg.examenesProvisional = !!p.perfil.examenesProvisional; await DB.setSetting('cfg', S.cfg); }
  }
  delete p.perfil;
  await DB.put('packs', p); S.packs[p.asig] = p; buildCatalog(p);
}
/* Paquetes cifrados publicados junto a la app. La clave llega una vez en el enlace (#k=...),
   nunca viaja al servidor (el fragmento # no se envía) y se guarda solo en este móvil. */
const Sync = {
  b64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); },
  async decrypt(buf, kb) {
    const key = await crypto.subtle.importKey('raw', Sync.b64u(kb), 'AES-GCM', false, ['decrypt']);
    const u = new Uint8Array(buf); const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12));
    const txt = await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return JSON.parse(txt);
  },
  async run(kb, force) {
    const idx = await (await fetch('packs/index.json', { cache: 'no-store' })).json(); let n = 0;
    for (const e of idx.paquetes) {
      const cur = S.packs[e.asig]; if (!force && cur && cur.versionPaquete === e.version) continue;
      const buf = await (await fetch(e.archivo + '?v=' + e.version, { cache: 'no-store' })).arrayBuffer();
      await installPack(await Sync.decrypt(buf, kb), e.version); n++;
    }
    return n;
  },
  /* Acepta el enlace entero o solo la clave. */
  parse(txt) { const m = String(txt || '').trim().match(/(?:#k=)?([A-Za-z0-9_-]{40,})\s*$/); return m ? m[1] : null; },
  async unlock(kb) {
    try { const n = await Sync.run(kb, true); await DB.setSetting('clave', kb); toast(n ? `Temario desbloqueado: ${Object.values(S.packs).map(p => p.nombre).join(', ')}` : 'Temario ya al día'); return true; }
    catch (e) { dialog(`<h2>No se ha podido desbloquear el temario</h2><p>${U.esc(e.message)}. Comprueba que tienes conexión y que la clave está completa.</p>`, [{ t: 'Cerrar' }]); return false; }
  },
  async boot() {
    const m = location.hash.match(/^#k=([A-Za-z0-9_-]{20,})/);
    if (m) { history.replaceState(null, '', location.pathname + '#inicio'); await Sync.unlock(m[1]); return; }
    const kb = await DB.setting('clave', null);
    if (kb && navigator.onLine) Sync.run(kb, false).then(n => { if (n) { toast('Temario actualizado'); route(); } }).catch(() => {});
  }
};
async function importPackFile(f) {
  if (!f) return;
  try {
    await installPack(JSON.parse(await f.text()));
    const p = Object.values(S.packs).sort((a, b) => a.importado < b.importado ? 1 : -1)[0];
    toast(`${p.nombre}: ${p.temas.length} temas importados`); location.hash = '#asig/' + p.asig; route();
  } catch (e) { dialog(`<h2>No se ha podido importar</h2><p>${U.esc(e.message)}</p>`, [{ t: 'Cerrar' }]); }
}
Acts.desbloquear = async () => {
  const kb = Sync.parse(($('#clave') || {}).value); if (!kb) { toast('La clave no está completa'); return; }
  if (await Sync.unlock(kb)) route();
};
Acts.exportar = async () => {
  let data = await DB.exportAll($('#cpPacks').checked);
  const pass = $('#cpPass').value; if (pass) data = await Crypt.encrypt(data, pass);
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `derecho-uned-copia-${U.today()}${pass ? '-cifrada' : ''}.json`; document.body.appendChild(a); a.click(); a.remove();
  await DB.setSetting('ultimaCopia', U.today()); toast('Copia descargada en la carpeta Descargas');
};
async function restoreFile(f) {
  if (!f) return;
  try {
    let data = JSON.parse(await f.text());
    if (data.formato === 'derecho-uned-copia-cifrada') {
      const pass = await dialog('<h2>Copia cifrada</h2><label class="field">Contraseña<input type="password"></label>', [{ t: 'Cancelar', v: null }, { t: 'Descifrar', v: '__input', cls: 'primary' }]);
      if (!pass) return; data = await Crypt.decrypt(data, pass);
    }
    const ok = await dialog('<h2>¿Restaurar la copia?</h2><p>Se sustituirá el progreso actual por el de la copia.</p>', [{ t: 'Cancelar', v: false }, { t: 'Restaurar', v: true, cls: 'primary' }]);
    if (!ok) return;
    const keepPacks = !Array.isArray(data.packs);
    await DB.importAll(data);
    if (keepPacks) for (const p of Object.values(S.packs)) await DB.put('packs', p);
    location.hash = '#inicio'; location.reload();
  } catch (e) { dialog(`<h2>No se ha podido restaurar</h2><p>${U.esc(e.message)}</p>`, [{ t: 'Cerrar' }]); }
}

/* ---------- Ajustes ---------- */
function vAjustes() {
  const c = S.cfg;
  view().innerHTML = `<h1>Ajustes</h1>
  <section class="card"><h2>Lectura</h2>
   <label class="field">Aspecto<select id="ajTema"><option value="auto">Según el móvil</option><option value="light">Claro</option><option value="dark">Oscuro</option></select></label>
   <label class="field">Tamaño de letra: <b id="ajLv">${S.ui.letra} %</b><input type="range" id="ajLetra" min="85" max="150" step="5" value="${S.ui.letra}"></label></section>
  <section class="card"><h2>Calendario laboral</h2>
   <label class="field">Primer jueves de un bloque de noches<input type="date" id="ajCiclo" value="${c.cicloInicio || ''}"></label>
   <label class="field">Vacaciones (una línea por periodo: inicio fin)<textarea id="ajVac" rows="3">${c.vacaciones.map(v => v.join(' ')).join('\n')}</textarea></label></section>
  <section class="card"><h2>Exámenes</h2>${c.examenes.map((e, i) => `<div class="row"><span class="grow">${U.esc(asigName(e.asig))}</span><input type="date" data-ex="${i}" value="${e.d}"><input type="time" data-exh="${i}" value="${e.h}"></div>`).join('')}
   <label class="check"><input type="checkbox" id="ajProv" ${c.examenesProvisional ? 'checked' : ''}> Fechas provisionales</label></section>
  <button class="btn primary" data-act="guardarAjustes">Guardar</button>`;
  $('#ajTema').value = S.ui.tema;
  $('#ajLetra').oninput = e => { $('#ajLv').textContent = e.target.value + ' %'; S.ui.letra = +e.target.value; applyUI(); };
  $('#ajTema').onchange = e => { S.ui.tema = e.target.value; applyUI(); };
}
Acts.guardarAjustes = async () => {
  const c = S.cfg; c.cicloInicio = $('#ajCiclo').value || c.cicloInicio;
  c.vacaciones = $('#ajVac').value.split('\n').map(l => l.trim().split(/\s+/)).filter(x => /^\d{4}-\d\d-\d\d$/.test(x[0]) && /^\d{4}-\d\d-\d\d$/.test(x[1]));
  $$('[data-ex]').forEach(i => c.examenes[+i.dataset.ex].d = i.value); $$('[data-exh]').forEach(i => c.examenes[+i.dataset.exh].h = i.value);
  c.examenesProvisional = $('#ajProv').checked;
  await DB.setSetting('cfg', c); await DB.setSetting('ui', S.ui); toast('Ajustes guardados');
};

/* ---------- Más ---------- */
function vMas() {
  const L = [['#calendario', 'Calendario', 'Plan de los próximos 28 días según tu turno'], ['#terminologia', 'Terminología jurídica', 'Entrenador de términos y definiciones'], ['#latin', 'Latín jurídico', 'Locuciones de tus materiales'],
    ['#simulacro', 'Simulacros', 'Examen con cronómetro y el formato oficial'], ['#respuestas', 'Entrenamiento de respuestas', 'Redactar con lenguaje jurídico'], ['#videoteca', 'Videoteca INTECCA', 'Tutorías por tema'],
    ['#estadisticas', 'Estadísticas', 'Progreso, errores y simulacros'], ['#copias', 'Copias y paquetes', 'Importar temario, copias de seguridad'], ['#ajustes', 'Ajustes', 'Letra, modo oscuro, turnos, exámenes']];
  view().innerHTML = `<h1>Más</h1>${L.map(([h, t, s]) => `<a class="card link" href="${h}"><h2>${t}</h2><p class="muted">${s}</p></a>`).join('')}<p class="muted small center">Derecho UNED 2027 · versión ${APPVER}</p>`;
}

/* ---------- Videoteca (etapa 7) ---------- */
async function vVideoteca(asig, tema) {
  const tok = S.rt;
  const vids = (await DB.all('videos')).filter(v => (!asig || v.asig === asig) && (!tema || (v.temas || []).includes(+tema)));
  if (tok !== S.rt) return; view().innerHTML = `<h1>Videoteca INTECCA</h1>${asig ? `<p class="muted">${U.esc(asigName(asig))}${tema ? ` · tema ${tema}` : ''}</p>` : ''}
  ${vids.length ? vids.map(v => `<div class="card"><h3>${U.esc(v.titulo)}</h3><p class="muted small">${U.esc(v.fecha || '')} · ${U.esc(v.tutor || '')} · ${U.esc(v.duracion || '')}</p><a href="${U.esc(v.url)}" target="_blank" rel="noopener">Abrir en INTECCA</a></div>`).join('')
    : `<div class="card"><p>Todavía no hay grabaciones registradas${tema ? ' para este tema' : ''}.</p><p class="muted">La búsqueda en INTECCA es la etapa 7. Te pediré permiso antes de entrar con tu sesión en Chrome; no se guardarán contraseñas ni cookies, y solo se registrarán enlaces, sin descargar vídeos.</p></div>`}`;
}

const APPVER = '0.3.9';
/* Botón propio de instalación (Chrome para Android lo permite). */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installEvt = e; const b = document.getElementById('instalar'); if (b) b.hidden = false; });
window.addEventListener('appinstalled', () => { S.installEvt = null; toast('App instalada: ya está en tu pantalla de inicio'); const b = document.getElementById('instalar'); if (b) b.hidden = true; });
Acts.instalar = async () => { if (!S.installEvt) { dialog('<h2>Instalar</h2><p>Pulsa los tres puntos ⋮ de Chrome, arriba a la derecha, y luego <b>Añadir a la pantalla de inicio</b> y <b>Instalar</b>.</p>', [{ t: 'Entendido' }]); return; } S.installEvt.prompt(); await S.installEvt.userChoice; S.installEvt = null; };
document.addEventListener('DOMContentLoaded', boot);
