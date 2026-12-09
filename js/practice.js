/* Repaso espaciado, terminología, latín, test por tema, simulacros, redacción y modo trayecto. */
'use strict';

const SUGERR = { termino: 'terminologico', cloze: 'terminologico', definicion: 'definicion', identifica: 'terminologico', distingue: 'confusion', corregir: 'conceptual', traduce: 'latin', locucion: 'latin', institucion: 'latin', ae: 'incompleta', test: 'conceptual' };
const cleanTerm = s => U.plain(s).replace(/\s*\(.*?\)\s*/g, ' ').replace(/^(el|la|los|las)\s+/i, '').trim();
function maskTerm(text, term) {
  let out = text; const t = cleanTerm(term);
  if (t.length > 3) out = out.replace(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '▢▢▢');
  return out;
}
function clozeParts(model, term) {
  const raw = [...String(model || '').matchAll(/(?<!\*)\*\*([^*]+?)\*\*(?!\*)/g)].map(m => m[1]);
  const keys = [...new Set(raw)].filter(k => k.length >= 3 && k.length <= 60 && k.split(' ').length <= 7 && U.norm(k) !== U.norm(cleanTerm(term))).slice(0, 3);
  return keys.length ? keys : null;
}

/* ---------- Motor de tarjetas ---------- */
const Card = {
  s: null,
  start(list, title, opts = {}) { Card.s = { list, i: 0, title, res: [], opts, t0: Date.now() }; Timer.begin(list[0] ? list[0].u.asig : null, 'repaso'); Card.render(); },
  cur() { return Card.s.list[Card.s.i]; },
  mode(u, it) {
    if (Card.s.opts.mode) return Card.s.opts.mode;
    const r = it ? it.reps : 0;
    if (u.kind === 'def') { const m = ['termino', 'cloze', 'definicion'][r % 3]; return m === 'cloze' && !clozeParts(u.model, u.term) ? 'definicion' : m; }
    if (u.kind === 'glo') return u.art ? 'definicion' : ['termino', 'definicion'][r % 2];
    if (u.kind === 'lat') { const ms = [u.lat.tr ? 'traduce' : null, 'locucion', u.lat.inst ? 'institucion' : null].filter(Boolean); return ms[r % ms.length]; }
    return u.kind;
  },
  render() {
    const s = Card.s; const c = view();
    if (s.i >= s.list.length) return Card.finish();
    const { u } = Card.cur(); const it = S.items.get(u.id); const m = Card.mode(u, it); s.m = m;
    const head = `<div class="sesshead"><span>${U.esc(s.title)}</span><span>${s.i + 1} / ${s.list.length}</span><button class="btn sm ghost" data-act="cardSalir">Salir</button></div><div class="meter"><i style="width:${100 * s.i / s.list.length}%"></i></div>`;
    const src = `<p class="src">${U.esc(asigName(u.asig))} · tema ${u.tema}${u.ref ? ' · ' + U.esc(u.ref) : ''} · <span class="tag ${SRS.status(it)}">${SRS.status(it)}</span></p>`;
    let body = '';
    if (m === 'termino' || m === 'identifica') body = `<p class="prompt-l">${m === 'identifica' ? 'Identifica el término a partir de esta explicación' : 'Escribe el término jurídico exacto'}</p><div class="prompt">${U.md(maskTerm(m === 'identifica' && u.llano ? u.llano : u.model, u.term))}</div><input class="ans" id="ans" autocomplete="off" autocapitalize="off" placeholder="Término">`;
    else if (m === 'cloze') { const keys = clozeParts(u.model, u.term); s.keys = keys; let txt = U.md(u.model); keys.forEach((k, i) => { txt = txt.replace('<strong>' + U.md(k) + '</strong>', `<input class="gap" data-g="${i}" autocomplete="off" size="${Math.min(30, Math.max(6, k.length))}">`); }); s.keys = keys.filter((k, i) => txt.includes(`data-g="${i}"`) || true); body = `<p class="prompt-l">Completa la definición: <b>${U.md(u.term)}</b></p><div class="prompt">${txt}</div>`; }
    else if (m === 'definicion') body = `<p class="prompt-l">Reconstruye la definición sin consultar</p><div class="prompt big">${U.md(u.term)}</div><textarea class="ans" id="ans" rows="5" placeholder="Escríbela con tus palabras y con los términos técnicos"></textarea>`;
    else if (m === 'distingue') { s.opts2 = u._opts; body = `<p class="prompt-l">¿A qué término corresponde esta definición?</p><div class="prompt">${U.md(maskTerm(u.model, u.term))}</div><div class="opts">${u._opts.map((o, i) => `<button class="opt" data-act="cardOpt" data-i="${i}">${U.md(o)}</button>`).join('')}</div>`; }
    else if (m === 'corregir') body = `<p class="prompt-l">Esta afirmación es jurídicamente imprecisa o falsa. Explica por qué y escribe la versión correcta</p><div class="prompt">${U.md(u._wrong)}</div><p class="muted small">Pregunta: ${U.md(u.q.q)}</p><textarea class="ans" id="ans" rows="4"></textarea>`;
    else if (m === 'traduce') body = `<p class="prompt-l">Traduce y explica</p><div class="prompt big lat">${U.esc(u.lat.loc)}</div><input class="ans" id="ans" autocomplete="off" placeholder="Traducción">`;
    else if (m === 'locucion') body = `<p class="prompt-l">Escribe la locución</p><div class="prompt">${U.md(maskTerm(u.lat.sig, u.lat.loc.replace(/\s*\(.*\)/, '')))}${u.lat.tr ? `<br><small class="muted">Traducción: «${U.esc(u.lat.tr)}»</small>` : ''}</div><input class="ans" id="ans" autocomplete="off" autocapitalize="off" placeholder="Locución">`;
    else if (m === 'institucion') { const pool = U.shuffle((S.packs[u.asig].latin || []).filter(l => l.loc !== u.lat.loc)).slice(0, 2).map(l => l.loc); u._opts = U.shuffle([u.lat.loc, ...pool]); body = `<p class="prompt-l">¿Qué locución se relaciona con esta institución?</p><div class="prompt">${U.esc(u.lat.inst)}</div><div class="opts">${u._opts.map((o, i) => `<button class="opt" data-act="cardOpt" data-i="${i}">${U.esc(o)}</button>`).join('')}</div>`; }
    else if (m === 'ae') body = `<p class="prompt-l">Responde sin consultar</p><div class="prompt">${U.md(u.q)}</div><textarea class="ans" id="ans" rows="7" placeholder="Desarrolla la respuesta"></textarea>`;
    else if (m === 'test') { const q = u.q; body = `<p class="prompt-l">Pregunta que fallaste</p><div class="prompt">${U.md(q.q)}</div><div class="opts">${q.o.map((o, i) => `<button class="opt" data-act="cardOpt" data-i="${i}">${String.fromCharCode(97 + i)}) ${U.md(o)}</button>`).join('')}</div>`; }
    const needsCheck = !['distingue', 'institucion', 'test'].includes(m);
    c.innerHTML = `${head}<section class="card flash">${body}${src}${needsCheck ? '<div class="row end"><button class="btn primary" data-act="cardCheck">Comprobar</button></div>' : ''}<div id="fb"></div></section>`;
    const a = $('#ans') || $('.gap'); if (a) a.focus();
    const enter = ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); Acts.cardCheck(); } };
    $$('input.ans, input.gap').forEach(x => x.addEventListener('keydown', enter));
  },
  /* Evalúa automáticamente lo que se puede y propone una nota; tú confirmas. */
  check(choice) {
    const s = Card.s; const { u } = Card.cur(); const m = s.m; let sug = 0, html = '';
    if (m === 'termino' || m === 'identifica') { const v = $('#ans').value; const sim = Math.max(U.similar(v, cleanTerm(u.term)), U.similar(v, u.term)); sug = sim >= 0.9 ? 2 : sim >= 0.7 ? 1 : 0; html = `<p class="${sug === 2 ? 'good' : sug ? 'warn' : 'bad'}">${sug === 2 ? 'Correcto' : sug ? 'Casi: revisa la forma exacta' : 'No es el término'}</p><p><b>Término:</b> ${U.md(u.term)}</p><p>${U.md(u.model)}</p>`; }
    else if (m === 'cloze') { const r = s.keys.map((k, i) => { const el = $(`.gap[data-g="${i}"]`); const v = el ? el.value : ''; return { k, v, ok: U.similar(v, k) >= 0.75 }; }); const n = r.filter(x => x.ok).length; sug = n === r.length ? 2 : n ? 1 : 0; html = `<ul class="plain">${r.map(x => `<li class="${x.ok ? 'good' : 'bad'}">${x.ok ? '✓' : '✗'} ${U.esc(x.v || '—')} → <b>${U.esc(x.k)}</b></li>`).join('')}</ul><p>${U.md(u.model)}</p>`; }
    else if (m === 'definicion' || m === 'ae' || m === 'corregir') { const v = $('#ans').value; const model = m === 'corregir' ? u.q.o[u.q.c] + '. ' + u.q.exp : u.model; const terms = U.keyTerms(model); const cv = U.coverage(v, terms); sug = !v.trim() ? 0 : cv.pct >= 0.65 ? 2 : cv.pct >= 0.3 ? 1 : 0; if (!terms.length) sug = v.trim() ? 1 : 0;
      html = `<p class="muted small">Cobertura de términos clave del modelo: <b>${Math.round(cv.pct * 100)} %</b> (${cv.hit.length} de ${terms.length}). Es una ayuda automática: decide tú la nota comparando con el modelo.</p>${cv.miss.length ? `<p><b>Te faltan:</b> ${cv.miss.map(x => `<span class="tag debil">${U.esc(x)}</span>`).join(' ')}</p>` : ''}${cv.hit.length ? `<p><b>Usas bien:</b> ${cv.hit.map(x => `<span class="tag dominado">${U.esc(x)}</span>`).join(' ')}</p>` : ''}<div class="model"><b>Respuesta modelo</b>${m === 'corregir' ? `<p><b>Correcta:</b> ${U.md(u.q.o[u.q.c])}</p><p>${U.md(u.q.exp)}</p>` : `<p>${U.md(model)}</p>`}</div>${m === 'ae' ? `<button class="btn sm" data-act="copiarClaude">Copiar para corregir con Claude</button>` : ''}`; }
    else if (m === 'traduce') { const v = $('#ans').value; const sim = U.similar(v, u.lat.tr); const cv = U.coverage(v, u.lat.tr.replace(/\[.*?\]/g, '').split(/[\s,]+/).filter(w => w.length > 3)); sug = sim >= 0.75 || cv.pct >= 0.7 ? 2 : sim >= 0.45 || cv.pct >= 0.4 ? 1 : 0; html = latCard(u.lat); }
    else if (m === 'locucion') { const v = $('#ans').value; const sim = U.similar(v, u.lat.loc.replace(/\s*\(.*\)/, '')); sug = sim >= 0.9 ? 2 : sim >= 0.7 ? 1 : 0; html = latCard(u.lat); }
    else if (m === 'distingue' || m === 'institucion') { const ok = u._opts[choice] === (m === 'distingue' ? u.term : u.lat.loc); sug = ok ? 2 : 0; $$('.opt').forEach((b, i) => { b.disabled = true; b.classList.add(u._opts[i] === (m === 'distingue' ? u.term : u.lat.loc) ? 'right' : i === choice ? 'wrong' : 'dim'); }); html = m === 'distingue' ? `<p>${U.md(u.model)}</p>` : latCard(u.lat); }
    else if (m === 'test') { const ok = choice === u.q.c; sug = ok ? 2 : 0; $$('.opt').forEach((b, i) => { b.disabled = true; b.classList.add(i === u.q.c ? 'right' : i === choice ? 'wrong' : 'dim'); }); html = `<p>${U.md(u.q.exp)}</p><p class="src">${U.esc(u.q.ref || '')}</p>`; }
    s.sug = sug; const btn = $('[data-act=cardCheck]'); if (btn) btn.remove();
    $('#fb').innerHTML = `<div class="feedback">${html}</div>
     <p class="prompt-l">¿Cómo te ha salido?</p><div class="grades">${[['No lo sabía', 0], ['Incompleto', 1], ['Bien', 2], ['Fácil', 3]].map(([l, g]) => `<button class="grade g${g} ${g === sug ? 'sug' : ''}" data-act="cardGrade" data-g="${g}">${l}</button>`).join('')}</div>
     <div id="errs" class="errs" hidden><p class="prompt-l">¿Qué ha fallado?</p>${SRS.ERRORS.filter(e => e[0] !== 'intuicion').map(e => `<button class="chip ${e[0] === SUGERR[m] ? 'on' : ''}" data-act="cardErr" data-e="${e[0]}">${e[1]}</button>`).join('')}<div class="row end"><button class="btn primary" data-act="cardNext">Siguiente</button></div></div>
     <p class="small"><label class="check"><input type="checkbox" id="intu"> Lo he acertado por intuición, sin dominarlo</label></p>`;
    $('#fb').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },
  async grade(g, e) {
    const s = Card.s; const { u } = Card.cur(); let it = S.items.get(u.id) || SRS.fresh(u.id, u.asig, u.kind, u.tema);
    const intu = $('#intu') && $('#intu').checked; if (intu && g >= 2) e = 'intuicion';
    SRS.grade(it, g, g < 2 ? e : (intu ? 'intuicion' : null)); await saveItem(it);
    await log({ t: 'resp', asig: u.asig, tema: u.tema, kind: u.kind, id: u.id, g, e: g < 2 || intu ? e : null, mode: s.m });
    if (u.kind === 'test') await log({ t: 'test', asig: u.asig, tema: u.tema, ok: g >= 2 });
    s.res.push({ u, g, e }); s.i++; Card.render();
  },
  async finish() {
    const s = Card.s; Timer.stop();
    const ok = s.res.filter(r => r.g >= 2).length; const fails = s.res.filter(r => r.g < 2);
    view().innerHTML = `<section class="card"><h1>Sesión terminada</h1><p class="big">${ok} de ${s.res.length} bien</p><p class="muted">${Math.round((Date.now() - s.t0) / 60000)} minutos</p>
     ${fails.length ? `<h2>Para volver mañana</h2><ul class="plain">${fails.map(r => `<li>${U.md(r.u.term || (r.u.lat && r.u.lat.loc) || U.plain(r.u.q && r.u.q.q || r.u.q))} <span class="tag debil">${U.esc((SRS.ERRORS.find(x => x[0] === r.e) || ['', ''])[1])}</span></li>`).join('')}</ul>` : ''}
     <p class="muted small">Un concepto solo cuenta como dominado cuando lo recuperas bien en dos días distintos.</p>
     <div class="row"><a class="btn primary" href="#inicio">Inicio</a><a class="btn" href="#repaso">Repaso</a></div></section>`;
    if (s.opts.onDone) s.opts.onDone(s.res);
  }
};
Acts.cardCheck = () => Card.check();
Acts.cardOpt = b => Card.check(+b.dataset.i);
Acts.cardGrade = b => { const g = +b.dataset.g; Card.s.g = g; if (g >= 2) Card.grade(g, null); else { $('#errs').hidden = false; $$('.grade').forEach(x => x.classList.toggle('picked', x === b)); $('#errs').scrollIntoView({ block: 'nearest' }); } };
Acts.cardErr = b => { $$('[data-act=cardErr]').forEach(x => x.classList.toggle('on', x === b)); };
Acts.cardNext = () => { const e = ($('[data-act=cardErr].on') || {}).dataset; Card.grade(Card.s.g, e ? e.e : SUGERR[Card.s.m]); };
Acts.cardSalir = () => Card.finish();
Acts.copiarClaude = () => {
  const { u } = Card.cur(); const v = ($('#ans') || {}).value || '';
  const txt = `Corrige mi respuesta de ${asigName(u.asig)} (UNED). Evalúa precisión terminológica, estructura, fundamentación, omisiones y errores conceptuales; muéstrame una respuesta modelo y dime qué repasar. No es una calificación oficial.\n\nPregunta: ${U.plain(u.q)}\n\nOrientación del curso (basada en el manual): ${U.plain(u.model)}\n\nMi respuesta: ${v}`;
  navigator.clipboard.writeText(txt).then(() => toast('Copiado. Pégalo en un chat con Claude.'), () => toast('No se ha podido copiar'));
};

/* ---------- Repaso inteligente ---------- */
async function vRepaso(asig) {
  const tok = S.rt;
  const q = queue(asig); const c = caps(); const done = (await reviewsDoneToday()).length;
  const nRev = Math.min(q.due.length, Math.max(0, c.rev - done)); const nNew = Math.min(q.nuevos.length, c.nuevos);
  const any = Object.keys(S.packs).length;
  const k = {}; for (const x of q.due) k[x.u.kind] = (k[x.u.kind] || 0) + 1;
  if (tok !== S.rt) return; view().innerHTML = `<h1>Repaso inteligente</h1>${asig ? `<p class="muted">${U.esc(asigName(asig))}</p>` : ''}
   <section class="card"><p class="big">${q.due.length} <small>pendientes</small> · ${q.nuevos.length} <small>nuevas</small></p>
    <p class="muted small">Hoy (${Cal.label(dayType()).toLowerCase()}): hasta ${c.rev} repasos y ${c.nuevos} nuevas. Llevas ${done} respuestas hoy.</p>
    ${Object.keys(k).length ? `<p class="small">${Object.entries(k).map(([a, b]) => `${{ def: 'definiciones', glo: 'glosario', lat: 'latín', ae: 'desarrollo', test: 'test fallados' }[a]}: ${b}`).join(' · ')}</p>` : ''}
    ${nRev + nNew ? `<button class="btn primary big" data-act="repasoGo" data-asig="${asig || ''}">Empezar: ${nRev + nNew} tarjetas</button>` : `<p>${any ? 'Nada pendiente por hoy. Las tarjetas entran cuando marcas apartados como estudiados.' : 'Importa una asignatura en <a href="#copias">Copias y paquetes</a>.'}</p>`}</section>
   <section class="card"><h2>Cómo funciona</h2><p>Cada tarjeta vuelve a 1, 3, 7, 14 y 30 días y luego más espaciada; si fallas, vuelve al principio. Las preguntas se responden escribiendo, sin pistas, y la nota la confirmas tú. Un test acertado no cuenta como dominio.</p></section>`;
}
Acts.repasoGo = b => {
  const asig = b.dataset.asig || null; const q = queue(asig); const c = caps();
  const list = [...q.due.slice(0, c.rev).map(x => ({ u: x.u })), ...q.nuevos.slice(0, c.nuevos)];
  if (list.length) Card.start(U.shuffle(list.slice(0, 15)).concat(list.slice(15)), 'Repaso de hoy');
};

/* ---------- Entrenador de terminología ---------- */
const TMODES = [['termino', 'Escribir el término exacto', 'Lees la definición y escribes el término'], ['identifica', 'Identificar a partir de la explicación', 'La explicación sencilla, sin el término'], ['cloze', 'Completar la definición', 'Rellenas las palabras clave del manual'], ['definicion', 'Reconstruir la definición', 'Escribes la definición entera'], ['distingue', 'Diferenciar conceptos similares', 'Eliges entre términos del mismo tema'], ['corregir', 'Corregir afirmaciones imprecisas', 'Explicas por qué una afirmación falla']];
function vTermino(asig, tema) {
  asig = asig || Object.keys(S.packs)[0]; const p = S.packs[asig];
  if (!p) { view().innerHTML = '<h1>Terminología jurídica</h1><p class="muted">Importa una asignatura primero.</p>'; return; }
  view().innerHTML = `<h1>Terminología jurídica</h1><div class="row wrap">${Object.values(S.packs).map(x => `<a class="chip ${x.asig === asig ? 'on' : ''}" href="#terminologia/${x.asig}">${U.esc(x.nombre)}</a>`).join('')}</div>
   <label class="field">Temas<select id="tmTema"><option value="est">Lo que ya he estudiado</option><option value="all">Todo el temario</option>${p.temas.map(t => `<option value="${t.n}" ${+tema === t.n ? 'selected' : ''}>Tema ${t.n}. ${U.esc(t.titulo)}</option>`).join('')}</select></label>
   ${TMODES.filter(([k]) => k !== 'corregir' || S.cat[asig].some(u => u.kind === 'test')).filter(([k]) => S.cat[asig].some(u => u.kind === 'def') || !['identifica', 'cloze'].includes(k)).map(([k, l, d]) => `<button class="card link" data-act="tmGo" data-m="${k}" data-asig="${asig}"><h2>${l}</h2><p class="muted">${d}</p></button>`).join('')}
   <p class="muted small">Cada acierto cuenta para la repetición espaciada. Un término no pasa a dominado hasta que lo recuerdas bien en dos días distintos.</p>`;
}
Acts.tmGo = b => {
  const asig = b.dataset.asig, m = b.dataset.m, sel = $('#tmTema').value;
  const okT = t => sel === 'all' ? true : sel === 'est' ? temaStudiedPct(asig, t) > 0 : t === +sel;
  let pool;
  if (m === 'corregir') {
    pool = S.cat[asig].filter(u => u.kind === 'test' && okT(u.tema)).map(u => { const w = U.shuffle(u.q.o.map((o, i) => i).filter(i => i !== u.q.c))[0]; return { u: Object.assign({}, u, { id: u.id + ':corr', kind: 'test', _wrong: u.q.o[w] }) }; });
  } else {
    const hasDef = S.cat[asig].some(u => u.kind === 'def');
    const base = u => u.kind === 'def' || (u.kind === 'glo' && !u.art && (!hasDef || (m !== 'cloze' && m !== 'identifica' && m !== 'distingue')));
    pool = S.cat[asig].filter(u => base(u) && okT(u.tema));
    if (m === 'cloze') pool = pool.filter(u => clozeParts(u.model, u.term));
    if (m === 'identifica') pool = pool.filter(u => u.llano);
    if (m === 'distingue') pool = pool.map(u => { const same = S.cat[asig].filter(x => x.kind === u.kind && !x.art && x.tema === u.tema && x.term !== u.term); if (same.length < 2) return null; return Object.assign({}, u, { _opts: U.shuffle([u.term, ...U.shuffle(same).slice(0, 2).map(x => x.term)]) }); }).filter(Boolean);
    // Prioriza lo débil y lo que toca repasar.
    pool = pool.map(u => ({ u, w: (() => { const it = S.items.get(u.id); const st = SRS.status(it); return { debil: 0, nuevo: 1, aprendiendo: 2, dominado: 3 }[st] + Math.random(); })() })).sort((a, b) => a.w - b.w);
  }
  if (!pool.length) { toast(sel === 'est' ? 'Aún no has marcado apartados como estudiados' : 'No hay términos para este modo'); return; }
  Card.start(pool.slice(0, 10).map(x => ({ u: x.u })), TMODES.find(x => x[0] === m)[1], { mode: m });
};

/* ---------- Latín jurídico ---------- */
function vLatin(asig) {
  const packs = asig ? [S.packs[asig]].filter(Boolean) : Object.values(S.packs);
  const L = packs.flatMap(p => (p.latin || []).map((l, i) => ({ l, u: S.cat[p.asig].find(x => x.kind === 'lat' && x.lat === l) })));
  view().innerHTML = `<h1>Latín jurídico</h1><p class="muted">${L.length} locuciones que aparecen en tus materiales${asig ? ' de ' + U.esc(asigName(asig)) : ''}. En Teoría del Derecho la traducción es de Claude; en las demás, la explicación es la del glosario de tu programa.</p>
   <div class="row wrap"><button class="btn primary" data-act="latGo" data-m="locucion" data-asig="${asig || ''}">Escribir la locución</button><button class="btn" data-act="latGo" data-m="traduce" data-asig="${asig || ''}">Traducir</button><button class="btn" data-act="latGo" data-m="institucion" data-asig="${asig || ''}">Relacionar con la institución</button></div>
   ${!asig ? `<div class="row wrap">${Object.values(S.packs).filter(p => (p.latin || []).length).map(p => `<a class="chip" href="#latin/${p.asig}">${U.esc(p.nombre)} (${p.latin.length})</a>`).join('')}</div>` : ''}
   ${L.map(({ l, u }) => `<div class="card">${latCard(l)}<p class="small"><span class="tag ${SRS.status(S.items.get(u.id))}">${SRS.status(S.items.get(u.id))}</span></p><details><summary>Ejercicio de memorización</summary><p>Tápala y di en voz alta: <b>${U.esc(l.tr)}</b>. ¿Cuál es la locución? Después explica en una frase con qué institución se relaciona (${U.esc(l.inst)}).</p></details></div>`).join('')}`;
}
Acts.latGo = b => {
  const m = b.dataset.m;
  const pool = Object.values(S.cat).flat().filter(u => u.kind === 'lat' && (!b.dataset.asig || u.asig === b.dataset.asig) && (m !== 'traduce' || u.lat.tr) && (m !== 'institucion' || u.lat.inst));
  if (!pool.length) { toast('No hay locuciones para este ejercicio'); return; }
  if (!pool.length) return;
  const sorted = pool.map(u => ({ u, w: { debil: 0, nuevo: 1, aprendiendo: 2, dominado: 3 }[SRS.status(S.items.get(u.id))] + Math.random() })).sort((a, b) => a.w - b.w);
  Card.start(sorted.slice(0, 10).map(x => ({ u: x.u })), 'Latín jurídico', { mode: b.dataset.m });
};

/* ---------- Test por tema (práctica, no cuenta como dominio) ---------- */
const TestTema = {
  start(c, asig, n) {
    const t = S.packs[asig].temas.find(x => x.n === n);
    if (!t.test.length) { c.innerHTML = `<section class="card"><h2>Test</h2><p>${S.packs[asig].examen.tipo === 'test' ? 'Este tema no tiene preguntas de test.' : 'Esta asignatura no se examina por test. Practica con la pestaña <b>Comprobación</b> y con <b>Práctica</b>.'}</p></section>`; return; }
    c.innerHTML = `<section class="card"><h2>Test del tema ${n}</h2><p class="muted small">${t.test.length} preguntas${t.test.some(q => q.vf) ? ' (incluye verdadero o falso, como la PEC)' : ''}${(nr => nr === 0 ? ' elaboradas sobre el manual (no son de exámenes reales)' : nr === t.test.length ? ', todas de exámenes reales' : `: ${nr} de exámenes reales y ${t.test.length - nr} elaboradas sobre el manual`)(t.test.filter(q => q.real).length)}. Sirven para practicar: los fallos pasan al repaso.</p>
     <div class="row wrap"><button class="btn primary" data-act="ttGo" data-asig="${asig}" data-n="${n}" data-k="10">10 preguntas</button><button class="btn" data-act="ttGo" data-asig="${asig}" data-n="${n}" data-k="999">Todas</button></div></section>`;
  }
};
Acts.ttGo = b => {
  const asig = b.dataset.asig, n = +b.dataset.n, k = +b.dataset.k;
  const qs = U.shuffle(S.cat[asig].filter(u => u.kind === 'test' && u.tema === n)).slice(0, k);
  const st = { qs, i: 0, ok: 0 }; const c = $('#tabc') || view();
  const show = () => {
    if (st.i >= qs.length) { c.innerHTML = `<section class="card"><h2>${st.ok} de ${qs.length}</h2><p class="muted">Los fallos ya están en tu repaso de mañana.</p><a class="btn" href="#tema/${asig}/${n}/test">Otra ronda</a></section>`; return; }
    const u = qs[st.i];
    c.innerHTML = `<section class="card flash"><p class="src">${st.i + 1} / ${qs.length}</p><div class="prompt">${U.md(u.q.q)}</div><div class="opts">${u.q.o.map((o, i) => `<button class="opt" data-i="${i}">${String.fromCharCode(97 + i)}) ${U.md(o)}</button>`).join('')}</div><div id="fb"></div></section>`;
    $$('.opt', c).forEach(bt => bt.onclick = async () => {
      const ch = +bt.dataset.i, ok = ch === u.q.c; if (ok) st.ok++;
      $$('.opt', c).forEach((x, i) => { x.disabled = true; x.classList.add(i === u.q.c ? 'right' : i === ch ? 'wrong' : 'dim'); });
      await log({ t: 'test', asig, tema: n, ok, id: u.id });
      if (!ok) { const it = S.items.get(u.id) || SRS.fresh(u.id, asig, 'test', n); SRS.grade(it, 0, 'conceptual'); await saveItem(it); }
      $('#fb', c).innerHTML = `<div class="feedback"><p class="${ok ? 'good' : 'bad'}">${ok ? 'Correcta' : 'Incorrecta'}</p><p>${U.md(u.q.exp)}</p><p class="src">${U.esc(u.q.ref || '')}</p></div><div class="row end"><button class="btn primary" id="nx">Siguiente</button></div>`;
      $('#nx', c).onclick = () => { st.i++; show(); };
    });
  };
  show();
};

/* ---------- Simulacros ---------- */
function vSimulacro(asig) {
  const packs = asig ? [S.packs[asig]].filter(Boolean) : Object.values(S.packs);
  view().innerHTML = `<h1>Simulacros</h1>${packs.length ? '' : '<p class="muted">Importa una asignatura.</p>'}
  ${packs.map(p => { const e = p.examen; return `<section class="card"><h2>${U.esc(p.nombre)}</h2>
   ${e && e.tipo === 'test' ? `<p>${e.mixto ? `Examen mixto de ${e.minutos} minutos. <b>Parte 1:</b> test de ${e.preguntas} preguntas de ${e.opciones} opciones; los fallos no restan y la nota sigue el baremo oficial no lineal (13 aciertos = 5). <b>Parte 2:</b> se ofrecen dos temas de desarrollo y contestas uno. La nota es la media de las dos partes; un cero en cualquiera es NO APTO` : `${e.preguntas} preguntas de ${e.opciones} opciones · ${e.minutos} minutos · acierto +${e.acierto}, fallo ${e.fallo}, en blanco ${e.blanco}`} · ${U.esc(e.material)}.</p><p class="muted small">${U.esc(e.estado)}. ${origenTest(p)} La nota es orientativa, no una calificación oficial.</p>
   <button class="btn primary" data-act="simGo" data-asig="${p.asig}">Empezar simulacro</button>${realesHtml(p)}` : e && e.tipo === 'desarrollo' ? `<p>${U.esc(SimDes.describe(p))} · ${e.minutos} minutos · ${U.esc(e.material)}.</p><p class="muted small">${U.esc(e.criterio)} La corrección es una autoevaluación con rúbrica pedagógica: no es una calificación oficial.</p>
   <button class="btn primary" data-act="simDesGo" data-asig="${p.asig}">Empezar simulacro</button>` : '<p class="muted">Formato pendiente de verificar.</p>'}</section>`; }).join('')}`;
}
function origenTest(p) {
  const all = p.temas.flatMap(t => t.test), nr = all.filter(q => q.real).length;
  return nr === 0 ? 'Las preguntas son nuevas, elaboradas sobre el manual por Claude, no de exámenes reales.' : nr === all.length ? 'Las preguntas son reales de exámenes anteriores.' : `El banco mezcla ${nr} preguntas reales de exámenes anteriores con ${all.length - nr} elaboradas por Claude sobre el manual.`;
}
// Exámenes reales completos: solo los que conservan casi todas sus preguntas en el banco.
function realesDe(p) {
  const byId = new Map(S.cat[p.asig].filter(u => u.kind === 'test' && u.q.id).map(u => [u.q.id, u]));
  return Object.entries(p.examenesReales || {}).map(([conv, ids]) => ({ conv, qs: ids.map(i => byId.get(i)).filter(Boolean) })).filter(x => x.qs.length >= Math.min(15, p.examen.preguntas))
    .sort((a, b) => { const k = c => +(c.match(/\d{4}/) || [0])[0] * 10 + (/^sep/i.test(c) ? 5 : 0); return k(b.conv) - k(a.conv); });
}
function realesHtml(p) {
  const ex = realesDe(p); if (!ex.length) return '';
  return `<details class="reales"><summary>Repetir un examen real (${ex.length})</summary><p class="muted small">Las preguntas salen en el orden del examen, con el mismo tiempo y baremo.</p><div class="row wrap">${ex.map(x => `<button class="btn" data-act="simGo" data-asig="${p.asig}" data-conv="${U.esc(x.conv)}">${U.esc(x.conv)} · ${x.qs.length}</button>`).join('')}</div></details>`;
}
Acts.simGo = b => {
  const p = S.packs[b.dataset.asig]; const e = p.examen; const conv = b.dataset.conv;
  let qs;
  if (conv) qs = (realesDe(p).find(x => x.conv === conv) || { qs: [] }).qs;
  else {
    // Reparto proporcional entre los temas: al menos una por tema mientras alcance.
    const byT = p.temas.map(t => U.shuffle(S.cat[p.asig].filter(u => u.kind === 'test' && u.tema === t.n)));
    qs = []; let r = 0; while (qs.length < e.preguntas && byT.some(x => x.length)) { const l = byT[r % byT.length]; if (l.length) qs.push(l.pop()); r++; }
    qs = U.shuffle(qs);
  }
  if (!qs.length) return;
  const sim = { asig: p.asig, conv, qs, resp: Array(qs.length).fill(null), i: 0, end: Date.now() + e.minutos * 60e3, t0: Date.now(), e };
  S.mixto = e.mixto ? { end: sim.end, t0: sim.t0 } : null;
  S.sim = sim; Timer.begin(p.asig, 'simulacro'); simShow();
  clearInterval(S.simTick); S.simTick = setInterval(() => { const el = $('#simclock'); if (!S.sim || !el) { clearInterval(S.simTick); return; } const ms = S.sim.end - Date.now(); if (ms <= 0) { clearInterval(S.simTick); simFinish(); return; } el.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`; el.classList.toggle('late', ms < 5 * 60e3); }, 500);
};
function simShow() {
  const s = S.sim; const u = s.qs[s.i];
  view().innerHTML = `<div class="sesshead sticky"><span>${s.conv ? 'Examen real · ' + U.esc(s.conv) : 'Simulacro · ' + U.esc(asigName(s.asig))}</span><b id="simclock">${s.e.minutos}:00</b></div>
   <div class="grid-n">${s.qs.map((_, i) => `<button class="n ${i === s.i ? 'cur' : ''} ${s.resp[i] !== null ? 'done' : ''}" data-act="simGoto" data-i="${i}">${i + 1}</button>`).join('')}</div>
   <section class="card flash"><p class="src">Pregunta ${s.i + 1} de ${s.qs.length}</p><div class="prompt">${U.md(u.q.q)}</div>
   <div class="opts">${u.q.o.map((o, i) => `<button class="opt ${s.resp[s.i] === i ? 'sel' : ''}" data-act="simPick" data-i="${i}">${String.fromCharCode(97 + i)}) ${U.md(o)}</button>`).join('')}</div>
   <div class="row"><button class="btn" data-act="simBlank">Dejar en blanco</button><span class="grow"></span>${s.i > 0 ? '<button class="btn" data-act="simPrev">‹</button>' : ''}${s.i < s.qs.length - 1 ? '<button class="btn" data-act="simNext">›</button>' : ''}</div></section>
   <button class="btn primary big" data-act="simEnd">Entregar</button>`;
}
Acts.simPick = b => { S.sim.resp[S.sim.i] = +b.dataset.i; if (S.sim.i < S.sim.qs.length - 1) S.sim.i++; simShow(); };
Acts.simBlank = () => { S.sim.resp[S.sim.i] = null; if (S.sim.i < S.sim.qs.length - 1) S.sim.i++; simShow(); };
Acts.simPrev = () => { S.sim.i--; simShow(); }; Acts.simNext = () => { S.sim.i++; simShow(); };
Acts.simGoto = b => { S.sim.i = +b.dataset.i; simShow(); };
Acts.simEnd = async () => { const blank = S.sim.resp.filter(x => x === null).length; const ok = await dialog(`<h2>¿Entregar?</h2><p>${blank ? `Tienes ${blank} en blanco.` : 'Has respondido todas.'}</p>`, [{ t: 'Seguir', v: false }, { t: 'Entregar', v: true, cls: 'primary' }]); if (ok) simFinish(); };
async function simFinish() {
  const s = S.sim; if (!s) return; S.sim = null; clearInterval(S.simTick); Timer.stop();
  let a = 0, f = 0, bl = 0; const det = s.qs.map((u, i) => { const r = s.resp[i]; if (r === null) bl++; else if (r === u.q.c) a++; else f++; return { id: u.id, tema: u.tema, r, c: u.q.c }; });
  const nota = s.e.baremo ? s.e.baremo[Math.min(a, s.e.baremo.length - 1)] : Math.min(10, Math.max(0, (a * s.e.acierto + f * s.e.fallo) * (s.conv && s.qs.length !== s.e.preguntas ? s.e.preguntas / s.qs.length : 1)));
  const rec = { id: 'sim' + Date.now(), asig: s.asig, conv: s.conv || '', fecha: new Date().toISOString(), n: s.qs.length, aciertos: a, fallos: f, blancos: bl, nota, dur: Date.now() - s.t0, detalle: det };
  await DB.put('sims', rec);
  for (const d of det) { await log({ t: 'test', asig: s.asig, tema: d.tema, ok: d.r === d.c, sim: true }); if (d.r !== d.c) { const it = S.items.get(d.id) || SRS.fresh(d.id, s.asig, 'test', d.tema); SRS.grade(it, 0, d.r === null ? 'incompleta' : 'conceptual'); await saveItem(it); } }
  const porTema = {}; det.filter(d => d.r !== d.c).forEach(d => porTema[d.tema] = (porTema[d.tema] || 0) + 1);
  const ciegas = f * s.e.fallo; // lo que han restado los fallos
  if (s.e.mixto && S.mixto) S.mixto.test = { nota, rec };
  view().innerHTML = `<section class="card"><h1>${s.e.mixto ? 'Parte 1 (test)' : 'Nota orientativa'}: ${nota.toFixed(2)}</h1><p>${a} bien · ${f} mal · ${bl} en blanco · ${Math.round(rec.dur / 60000)} min</p>
   <p class="muted small">${s.e.baremo ? `Baremo oficial no lineal: ${a} aciertos = ${nota.toFixed(1)}. Los fallos no restan, así que no dejes ninguna en blanco.` : `Calculada con el baremo de la guía (+${s.e.acierto} / ${s.e.fallo} / 0)${s.conv && s.qs.length !== s.e.preguntas ? ` y reescalada a ${s.e.preguntas} preguntas, porque de esta convocatoria hay ${s.qs.length} en el banco (las dudosas se han dejado fuera)` : ''}. Los fallos te han restado ${Math.abs(ciegas).toFixed(2)} puntos.`} No es una calificación oficial.</p>
   ${s.e.mixto ? `<button class="btn primary big" data-act="simDesGo" data-asig="${s.asig}">Parte 2: pregunta de desarrollo (quedan ${Math.max(0, Math.round((S.mixto.end - Date.now()) / 60000))} min)</button>` : ''}
   ${Object.keys(porTema).length ? `<h2>Fallos por tema</h2><ul class="plain">${Object.entries(porTema).sort((x, y) => y[1] - x[1]).map(([t, n]) => `<li><a href="#tema/${s.asig}/${t}">Tema ${t}. ${U.esc(S.packs[s.asig].temas.find(x => x.n === +t).titulo)}</a>: ${n}</li>`).join('')}</ul>` : ''}</section>
   <h2>Corrección razonada</h2>${s.qs.map((u, i) => { const r = s.resp[i]; return `<section class="card"><p class="src">${i + 1} · tema ${u.tema} · ${r === null ? 'en blanco' : r === u.q.c ? 'bien' : 'mal'}</p><p>${U.md(u.q.q)}</p><ul class="plain">${u.q.o.map((o, j) => `<li class="${j === u.q.c ? 'good' : j === r ? 'bad' : ''}">${String.fromCharCode(97 + j)}) ${U.md(o)}</li>`).join('')}</ul><p class="muted">${U.md(u.q.exp)}</p></section>`; }).join('')}
   <a class="btn primary" href="#inicio">Inicio</a>`;
}

/* ---------- Entrenamiento de respuestas jurídicas ---------- */
const NIVELES = [['cortas', '1. Respuestas cortas', 'Define en una o dos frases un término del glosario'], ['definiciones', '2. Definiciones', 'Reconstruye la definición exacta del manual'], ['explicaciones', '3. Explicaciones completas', 'Preguntas de desarrollo del tema'], ['comparaciones', '4. Comparaciones', 'Se activa con las asignaturas de desarrollo'], ['temas', '5. Desarrollo de temas', 'Estado Constitucional (pregunta de desarrollo)'], ['supuestos', '6. Supuestos prácticos', 'Procesal y Civil'], ['comentarios', '7. Comentarios de texto', 'Historia y Fundamentos Clásicos']];
const RUBRICA = ['Precisión terminológica', 'Estructura', 'Fundamentación', 'Identificación de instituciones', 'Razonamiento', 'Aplicación de conceptos', 'Integridad', 'Claridad'];
function vRespuestas(asig, item) {
  asig = asig || Object.keys(S.packs)[0]; const p = S.packs[asig];
  if (!p) { view().innerHTML = '<h1>Entrenamiento de respuestas</h1><p class="muted">Importa una asignatura.</p>'; return; }
  if (item && item.startsWith('ae:')) { const [, n, i] = item.split(':'); const u = S.cat[asig].find(x => x.id === `${asig}:ae:${n}:${i}`); if (u) return redaccion(u); }
  view().innerHTML = `<h1>Entrenamiento de respuestas</h1><p class="muted">${U.esc(p.nombre)}. Aprende a responder con lenguaje jurídico, de lo corto a lo largo.</p>
   ${NIVELES.map(([k, l, d], i) => `<button class="card link ${i > 2 ? 'off' : ''}" ${i > 2 ? 'disabled' : `data-act="redGo" data-k="${k}" data-asig="${asig}"`}><h2>${l}</h2><p class="muted">${d}</p></button>`).join('')}
   <p class="muted small">La corrección usa una rúbrica pedagógica, no el baremo oficial: Teoría del Derecho se examina por test y no tiene criterios publicados para respuestas largas.</p>`;
}
Acts.redGo = b => {
  const asig = b.dataset.asig, k = b.dataset.k; const ok = u => temaStudiedPct(asig, u.tema) > 0;
  let pool = S.cat[asig].filter(u => (k === 'cortas' ? u.kind === 'glo' : k === 'definiciones' ? u.kind === 'def' : u.kind === 'ae'));
  const st = pool.filter(ok); if (st.length) pool = st;
  const u = U.shuffle(pool)[0]; if (!u) return;
  redaccion(k === 'cortas' || k === 'definiciones' ? Object.assign({}, u, { q: `Define con precisión: **${u.term}**` }) : u);
};
function redaccion(u) {
  view().innerHTML = `<a class="back" href="#respuestas/${u.asig}">‹ Niveles</a><section class="card"><p class="src">Tema ${u.tema}${u.ref ? ' · ' + U.esc(u.ref) : ''}</p><div class="prompt">${U.md(u.q)}</div>
   <textarea id="red" rows="10" placeholder="Escribe tu respuesta. Usa los términos técnicos, ordena las ideas y justifica."></textarea>
   <p class="muted small" id="redw">0 palabras</p><div class="row end"><button class="btn primary" data-act="redCheck">Corregir</button></div><div id="redfb"></div></section>`;
  $('#red').oninput = e => $('#redw').textContent = U.words(e.target.value) + ' palabras';
  S.red = u;
}
Acts.redCheck = () => {
  const u = S.red; const v = $('#red').value; const terms = U.keyTerms(u.model); const cv = U.coverage(v, terms);
  const sugI = cv.pct >= 0.65 ? 2 : cv.pct >= 0.3 ? 1 : 0; const sugP = sugI;
  $('#redfb').innerHTML = `<div class="feedback"><h3>1. Comparación con la respuesta esperada</h3><p>Términos clave presentes: <b>${cv.hit.length} de ${terms.length}</b> (${Math.round(cv.pct * 100)} %).</p>
   ${cv.miss.length ? `<p><b>Omisiones:</b> ${cv.miss.map(x => `<span class="tag debil">${U.esc(x)}</span>`).join(' ')}</p>` : ''}${cv.hit.length ? `<p><b>Bien empleados:</b> ${cv.hit.map(x => `<span class="tag dominado">${U.esc(x)}</span>`).join(' ')}</p>` : ''}
   <div class="model"><b>Respuesta modelo (orientación del curso, basada en el manual)</b><p>${U.md(u.model)}</p></div>
   <h3>2. Rúbrica pedagógica (no oficial)</h3><p class="muted small">Puntúa cada criterio comparando tu texto con el modelo: 0 no, 1 en parte, 2 sí.</p>
   ${RUBRICA.map((r, i) => `<div class="rub"><span>${r}</span>${[0, 1, 2].map(g => `<button class="chip ${((i === 0 && g === sugP) || (i === 6 && g === sugI)) ? 'on' : ''}" data-act="rubPick" data-r="${i}" data-g="${g}">${g}</button>`).join('')}</div>`).join('')}
   <h3>3. Errores detectados</h3>${SRS.ERRORS.filter(e => e[0] !== 'intuicion').map(e => `<button class="chip" data-act="rubErr" data-e="${e[0]}">${e[1]}</button>`).join('')}
   <div class="row wrap"><button class="btn" data-act="redClaude">Copiar para corregir con Claude</button><button class="btn primary" data-act="redSave">Guardar y programar repaso</button></div></div>`;
};
Acts.rubPick = b => { $$(`[data-act=rubPick][data-r="${b.dataset.r}"]`).forEach(x => x.classList.toggle('on', x === b)); };
Acts.rubErr = b => b.classList.toggle('on');
Acts.redClaude = () => { const u = S.red; const txt = `Corrige mi respuesta de ${asigName(u.asig)} (UNED, 1.º de Derecho). Evalúa: precisión terminológica, estructura, fundamentación, identificación de instituciones, razonamiento, aplicación, integridad y claridad. Señala errores conceptuales y terminológicos y omisiones, muéstrame una respuesta modelo y compárala con la mía. No es una calificación oficial.\n\nPregunta: ${U.plain(u.q)}\n\nOrientación del curso (basada en el manual): ${U.plain(u.model)}\n\nMi respuesta:\n${$('#red').value}`; navigator.clipboard.writeText(txt).then(() => toast('Copiado. Pégalo en un chat con Claude.'), () => toast('No se ha podido copiar')); };
Acts.redSave = async () => {
  const u = S.red; const sc = RUBRICA.map((_, i) => { const on = $(`[data-act=rubPick][data-r="${i}"].on`); return on ? +on.dataset.g : 0; });
  const total = sc.reduce((a, b) => a + b, 0) / (RUBRICA.length * 2); const errs = $$('[data-act=rubErr].on').map(x => x.dataset.e);
  const g = total >= 0.75 ? 2 : total >= 0.4 ? 1 : 0;
  const id = u.kind === 'ae' ? u.id : u.id; const it = S.items.get(id) || SRS.fresh(id, u.asig, u.kind, u.tema); SRS.grade(it, g, errs[0] || (g < 2 ? 'incompleta' : null)); await saveItem(it);
  await log({ t: 'redaccion', asig: u.asig, tema: u.tema, id, rub: sc, total, e: errs[0] || null, g });
  for (const e of errs.slice(1)) await log({ t: 'resp', asig: u.asig, tema: u.tema, id, g, e });
  toast(`Guardado: ${Math.round(total * 100)} % de la rúbrica. Vuelve el ${U.fmtDay(it.due)}.`); location.hash = '#respuestas/' + u.asig;
};

/* ---------- Modo trayecto ---------- */
function vTrayecto() {
  const a = Object.keys(S.packs)[0];
  const bm = a ? (S.progress.get('tts:' + a) || S.progress.get('pos')) : null;
  view().innerHTML = `<h1>Modo trayecto</h1><p class="muted">Para el tren. Funciona sin conexión.</p>
   <section class="card"><h2>¿Cuánto tienes?</h2><div class="seg big">${[10, 15, 20].map(m => `<button class="chip ${m === (S.tray || 15) ? 'on' : ''}" data-act="trMin" data-m="${m}">${m} min</button>`).join('')}</div></section>
   ${a ? `<section class="card"><h2>Escuchar el temario</h2><p>${bm ? `Sigues por el tema ${bm.tema}, apartado ${U.esc(bm.ap)}.` : 'Empiezas por el tema 1.'}</p><button class="btn primary big" data-act="trEsc" data-asig="${a}">Escuchar</button>
    <p class="muted small">Usa la voz del móvil. Para que funcione sin internet, el S25 necesita tener descargada la voz en español (lo explico en las instrucciones de instalación).</p></section>
   <section class="card"><h2>Preguntas rápidas</h2><p>Terminología y latín de lo que ya has estudiado. Respondes de cabeza, en voz baja, y te puntúas.</p><button class="btn primary big" data-act="trPreg">Empezar</button></section>` : '<p class="muted">Importa una asignatura.</p>'}`;
}
Acts.trMin = b => { S.tray = +b.dataset.m; $$('[data-act=trMin]').forEach(x => x.classList.toggle('on', x === b)); };
Acts.trEsc = b => {
  const asig = b.dataset.asig; const bm = S.progress.get('tts:' + asig) || S.progress.get('pos') || { tema: 1, ap: null, b: 0 };
  location.hash = `#tema/${asig}/${bm.tema}/${bm.ap || ''}`;
  const stopAt = Date.now() + (S.tray || 15) * 60e3;
  setTimeout(() => { const its = temaItems(asig, bm.tema, bm.ap, bm.b); its.forEach(it => { const m = it.mark; it.mark = () => { m(); if (Date.now() > stopAt) { TTS.stop(); toast('Tiempo cumplido. Punto guardado.'); } }; }); TTS.play(its, () => toast('Fin del tema')); Timer.begin(asig, 'trayecto'); }, 450);
};
Acts.trPreg = () => {
  const pool = Object.values(S.cat).flat().filter(u => (u.kind === 'def' || u.kind === 'lat' || u.kind === 'glo') && unlocked(u));
  if (!pool.length) { toast('Marca primero algún apartado como estudiado'); return; }
  const due = pool.filter(u => SRS.isDue(S.items.get(u.id)));
  const list = U.shuffle(due).concat(U.shuffle(pool.filter(u => !due.includes(u)))).slice(0, Math.round((S.tray || 15) * 1.5));
  const end = Date.now() + (S.tray || 15) * 60e3; let i = 0, ok = 0;
  Timer.begin(list[0].asig, 'trayecto');
  const show = (rev) => {
    if (i >= list.length || Date.now() > end) { Timer.stop(); view().innerHTML = `<section class="card"><h1>${ok} de ${i}</h1><p class="muted">Repaso del trayecto guardado.</p><a class="btn primary" href="#inicio">Inicio</a></section>`; return; }
    const u = list[i]; const front = u.kind === 'lat' ? u.lat.loc : U.md(u.term); const back = u.kind === 'lat' ? `${U.esc(u.lat.tr)}. ${U.esc(u.lat.sig)}` : U.md(u.model);
    const left = Math.max(0, Math.round((end - Date.now()) / 60000));
    view().innerHTML = `<div class="sesshead"><span>Trayecto · quedan ${left} min</span><span>${i + 1}</span><a class="btn sm ghost" href="#inicio">Salir</a></div>
     <section class="card flash tray"><p class="prompt-l">${u.kind === 'lat' ? '¿Qué significa?' : 'Defínelo de cabeza'}</p><div class="prompt big">${front}</div>
     ${rev ? `<div class="feedback"><p>${back}</p></div><div class="grades">${[['No', 0], ['A medias', 1], ['Sí', 2]].map(([l, g]) => `<button class="grade g${g}" data-g="${g}">${l}</button>`).join('')}</div>` : '<button class="btn primary big" id="rv">Ver respuesta</button>'}</section>`;
    if (!rev) $('#rv').onclick = () => show(true);
    else $$('.grade').forEach(b => b.onclick = async () => { const g = +b.dataset.g; if (g === 2) ok++; const it = S.items.get(u.id) || SRS.fresh(u.id, u.asig, u.kind, u.tema); SRS.grade(it, g, g < 2 ? (u.kind === 'lat' ? 'latin' : 'definicion') : null); await saveItem(it); await log({ t: 'resp', asig: u.asig, tema: u.tema, kind: u.kind, id: u.id, g, e: g < 2 ? (u.kind === 'lat' ? 'latin' : 'definicion') : null, mode: 'trayecto' }); i++; show(false); });
  };
  show(false);
};

/* ---------- Simulacro de desarrollo (teóricas + caso práctico o comentario) ---------- */
const SimDes = {
  describe(p) { if (p.examen.mixto) return 'Parte 2: se ofrecen dos temas de desarrollo y contestas uno'; return p.examen.partes.map(x => x.k === 'teorica' ? `${x.n} preguntas teóricas${x.responder ? ` (contestas ${x.responder})` : ''}` : x.k === 'caso' ? `${x.n} caso práctico` : `${x.n} comentario de texto obligatorio`).join(' + '); },
  build(p) {
    if (p.examen.mixto) {
      const guias = U.shuffle(p.temas.flatMap(t => t.autoeval.map(g => ({ tema: t.n, g })))).slice(0, 2);
      const end = S.mixto && S.mixto.end > Date.now() ? S.mixto.end : Date.now() + 60 * 60e3;
      return { asig: p.asig, titulo: 'Simulacro mixto', idx: -1, mixto: true, opciones: guias, elegida: 0, qs: [{ tipo: 'teorica', q: '' }], resp: [''], end, t0: Date.now() };
    }
    const sims = p.simulacros || []; const done = new Set(((S.progress.get('simdes:' + p.asig) || {}).usados) || []);
    const pick = sims.find((x, i) => !done.has(i)) || sims[Math.floor(Math.random() * sims.length)];
    const idx = sims.indexOf(pick); const qs = [];
    const nT = (p.examen.partes.find(x => x.k === 'teorica') || {}).n || 2;
    let teo = pick ? pick.teoricas.slice(0, nT) : [];
    while (teo.length < nT) { const t = U.shuffle(p.temas)[0]; teo.push(`${t.titulo} (tema ${t.n})`); }
    teo.forEach(q => qs.push({ tipo: 'teorica', q }));
    const prac = p.examen.partes.find(x => x.k !== 'teorica');
    if (prac) {
      let cand = (p.casos || []).filter(c => prac.k === 'comentario' ? c.tipo === 'comentario' : c.tipo !== 'comentario');
      if (pick && pick.comentario) { const byId = cand.find(c => p.casos.indexOf(c) === pick.comentario - 1 || c.titulo === (p.casos[pick.comentario - 1] || {}).titulo); if (byId) cand = [byId]; }
      const conSol = cand.filter(c => c.solucion || c.solucionHtml); const c = U.shuffle(conSol.length ? conSol : cand)[0];
      if (c) qs.push({ tipo: prac.k, caso: p.casos.indexOf(c) });
    }
    return { asig: p.asig, titulo: pick ? pick.titulo : 'Simulacro', idx, qs, resp: qs.map(() => ''), end: Date.now() + p.examen.minutos * 60e3, t0: Date.now() };
  },
  show() {
    const s = S.simd; if (!s) { location.hash = '#simulacro'; return; } const p = S.packs[s.asig];
    if (s.mixto) {
      view().innerHTML = `<div class="sesshead sticky"><span>Parte 2 · ${U.esc(p.nombre)}</span><b id="simclock">—</b></div><p class="muted small">Elige uno de los dos temas y desarróllalo. ${U.esc(p.examen.material)}.</p>
       ${s.opciones.map((o, i) => `<label class="card link"><input type="radio" name="elige" value="${i}" ${i === s.elegida ? 'checked' : ''}> <b>Tema ${i + 1}:</b> ${U.md(o.g.q.replace(/\s*\(pregunta de desarrollo.*$/, ''))}</label>`).join('')}
       <textarea data-r="0" rows="14" placeholder="Desarrolla el tema elegido">${U.esc(s.resp[0])}</textarea><button class="btn primary big" data-act="simDesEnd">Entregar</button>`;
      $$('input[name=elige]').forEach(r => r.onchange = () => { s.elegida = +r.value; });
      $('textarea[data-r]').oninput = e => { s.resp[0] = e.target.value; };
      return;
    }
    view().innerHTML = `<div class="sesshead sticky"><span>${U.esc(s.titulo)} · ${U.esc(p.nombre)}</span><b id="simclock">${p.examen.minutos}:00</b></div>
     <p class="muted small">${U.esc(SimDes.describe(p))}. ${U.esc(p.examen.material)}. Escribe como en el papel: estructura, términos exactos y fundamento.</p>
     ${s.qs.map((q, i) => { const c = q.caso !== undefined ? p.casos[q.caso] : null; return `<section class="card"><p class="kicker">${q.tipo === 'teorica' ? 'Pregunta teórica ' + (i + 1) : q.tipo === 'caso' ? 'Caso práctico' : 'Comentario de texto'}</p>
       ${q.q ? `<div class="prompt">${U.md(q.q)}</div>` : ''}${c ? `<h3>${U.esc(c.titulo)}</h3>${c.fuente ? `<p class="src">${safeHtml(c.fuente)}</p>` : ''}<blockquote><p>${U.md(c.caso)}</p></blockquote>${c.pregunta ? `<p><b>${U.md(c.pregunta).replace(/\n/g, '<br>')}</b></p>` : ''}` : ''}
       <textarea data-r="${i}" rows="10">${U.esc(s.resp[i])}</textarea></section>`; }).join('')}
     <button class="btn primary big" data-act="simDesEnd">Entregar</button>`;
    $$('textarea[data-r]').forEach(t => t.oninput = () => { s.resp[+t.dataset.r] = t.value; });
  },
  async finish() {
    const s = S.simd; const p = S.packs[s.asig]; S.simd = null; clearInterval(S.simTick); Timer.stop();
    const prog = S.progress.get('simdes:' + p.asig) || { id: 'simdes:' + p.asig, usados: [] }; if (s.idx >= 0) prog.usados.push(s.idx); await saveProgress(prog);
    S.simdRes = s;
    const crit = (p.rubrica && p.rubrica.length ? p.rubrica.map(r => r.t) : RUBRICA);
    if (s.mixto) {
      const o = s.opciones[s.elegida];
      view().innerHTML = `<section class="card"><h1>Autocorrección de la parte 2</h1><p><b>${U.md(o.g.q.replace(/\s*\(pregunta de desarrollo.*$/, ''))}</b></p><details><summary>Tu respuesta (${U.words(s.resp[0])} palabras)</summary><p>${U.esc(s.resp[0]).replace(/\n/g, '<br>') || '<i>En blanco</i>'}</p></details>
        <div class="model"><b>Guía de lo que debe tener</b><p>${U.md(o.g.orientacion).replace(/\n/g, '<br>')}</p></div>
        <p class="muted small">Puntúa cada criterio (0 no, 1 en parte, 2 sí). Rúbrica pedagógica, no oficial: la guía no publica baremo para el desarrollo.</p>
        ${crit.map((r, k) => `<div class="rub"><span>${U.esc(r)}</span>${[0, 1, 2].map(g => `<button class="chip" data-act="rubSim" data-q="0" data-r="${k}" data-g="${g}">${g}</button>`).join('')}</div>`).join('')}</section>
        <div class="row wrap"><button class="btn" data-act="simDesClaude">Copiar para corregir con Claude</button><button class="btn primary" data-act="simDesSave">Guardar resultado</button></div>`;
      return;
    }
    view().innerHTML = `<section class="card"><h1>Autocorrección</h1><p class="muted">${Math.round((Date.now() - s.t0) / 60000)} minutos. Compara cada respuesta con su referencia y puntúa con la rúbrica. Es una rúbrica pedagógica, no el baremo oficial: ${U.esc(p.examen.criterio)}</p></section>
     ${s.qs.map((q, i) => { const c = q.caso !== undefined ? p.casos[q.caso] : null; const tema = q.q ? (p.temas.find(t => q.q.includes('Lección ' + t.n + '.') || q.q.includes('tema ' + t.n + ')')) || null) : null;
       return `<section class="card"><p class="kicker">${q.tipo === 'teorica' ? 'Pregunta teórica ' + (i + 1) : q.tipo === 'caso' ? 'Caso práctico' : 'Comentario de texto'}</p>${q.q ? `<p><b>${U.md(q.q)}</b></p>` : `<p><b>${U.esc(c.titulo)}</b></p>`}
       <details><summary>Tu respuesta (${U.words(s.resp[i])} palabras)</summary><p>${U.esc(s.resp[i]).replace(/\n/g, '<br>') || '<i>En blanco</i>'}</p></details>
       ${c ? (c.solucionHtml ? `<div class="model rich">${safeHtml(c.solucionHtml)}</div>` : c.solucion ? `<div class="model"><b>Solución</b><p>${U.md(c.solucion).replace(/\n/g, '<br>')}</p></div>` : '<p class="muted">Tus materiales no traen la solución de este caso.</p>') : `<p class="muted">Referencia: ${tema ? `<a href="#tema/${p.asig}/${tema.n}">tema ${tema.n}. ${U.esc(tema.titulo)}</a>` : 'el epígrafe correspondiente del temario'}.</p>`}
       ${crit.map((r, k) => `<div class="rub"><span>${U.esc(r)}</span>${[0, 1, 2].map(g => `<button class="chip" data-act="rubSim" data-q="${i}" data-r="${k}" data-g="${g}">${g}</button>`).join('')}</div>`).join('')}</section>`; }).join('')}
     <div class="row wrap"><button class="btn" data-act="simDesClaude">Copiar todo para corregir con Claude</button><button class="btn primary" data-act="simDesSave">Guardar resultado</button></div>`;
  }
};
Acts.simDesGo = b => {
  const p = S.packs[b.dataset.asig]; S.simd = SimDes.build(p); Timer.begin(p.asig, 'simulacro');
  location.hash = '#simdes';
  clearInterval(S.simTick); S.simTick = setInterval(() => { const el = $('#simclock'); if (!S.simd) { clearInterval(S.simTick); return; } if (!el) return; const ms = S.simd.end - Date.now(); if (ms <= 0) { clearInterval(S.simTick); SimDes.finish(); return; } el.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`; el.classList.toggle('late', ms < 10 * 60e3); }, 500);
};
Acts.simDesEnd = async () => { const blank = S.simd.resp.filter(r => !r.trim()).length; const ok = await dialog(`<h2>¿Entregar?</h2><p>${blank ? `Tienes ${blank} respuesta(s) en blanco.` : 'Has respondido todo.'}</p>`, [{ t: 'Seguir', v: false }, { t: 'Entregar', v: true, cls: 'primary' }]); if (ok) SimDes.finish(); };
Acts.rubSim = b => { $$(`[data-act=rubSim][data-q="${b.dataset.q}"][data-r="${b.dataset.r}"]`).forEach(x => x.classList.toggle('on', x === b)); };
Acts.simDesClaude = () => { const s = S.simdRes; const p = S.packs[s.asig]; if (s.mixto) { const o = s.opciones[s.elegida]; const t = `Corrige mi pregunta de desarrollo de ${p.nombre} (UNED). Evalúa precisión terminológica, estructura, fundamentación y omisiones, dame una respuesta modelo y una nota orientativa de 0 a 10 (no oficial).\n\nPregunta: ${U.plain(o.g.q)}\n\nMi respuesta:\n${s.resp[0]}`; navigator.clipboard.writeText(t).then(() => toast('Copiado. Pégalo en un chat con Claude.'), () => toast('No se ha podido copiar')); return; } const txt = `Corrige mi simulacro de ${p.nombre} (UNED). Formato: ${SimDes.describe(p)}. Criterio de la guía: ${p.examen.criterio} Para cada respuesta: errores conceptuales y terminológicos, omisiones, estructura, respuesta modelo y nota orientativa (no oficial).\n\n` + s.qs.map((q, i) => { const c = q.caso !== undefined ? p.casos[q.caso] : null; return `${i + 1}. ${q.q ? U.plain(q.q) : (c.tipo === 'comentario' ? 'Comentario: ' : 'Caso: ') + U.plain(c.caso)}\nMi respuesta: ${s.resp[i]}`; }).join('\n\n'); navigator.clipboard.writeText(txt).then(() => toast('Copiado. Pégalo en un chat con Claude.'), () => toast('No se ha podido copiar')); };
Acts.simDesSave = async () => {
  const s = S.simdRes; const p = S.packs[s.asig]; const per = s.qs.map((q, i) => { const on = $$(`[data-act=rubSim][data-q="${i}"].on`).map(x => +x.dataset.g); const max = $$(`[data-act=rubSim][data-q="${i}"][data-g="2"]`).length * 2; return max ? on.reduce((a, b) => a + b, 0) / max : 0; });
  let nota = 10 * per.reduce((a, b) => a + b, 0) / per.length;
  if (s.mixto && S.mixto && S.mixto.test) {
    const t = S.mixto.test.nota; const media = (t === 0 || nota === 0) ? 0 : (t + nota) / 2;
    await DB.put('sims', { id: 'sim' + Date.now(), asig: s.asig, fecha: new Date().toISOString(), n: 21, aciertos: S.mixto.test.rec.aciertos, fallos: S.mixto.test.rec.fallos, blancos: S.mixto.test.rec.blancos, nota: media, dur: Date.now() - S.mixto.t0, mixto: true, partes: [t, nota] });
    S.mixto = null; toast(`Test ${t.toFixed(1)} + desarrollo ${nota.toFixed(1)} → ${(t === 0 || nota === 0) ? 'NO APTO (un cero en una parte)' : 'media ' + media.toFixed(2)} (orientativa)`); location.hash = '#estadisticas'; return;
  }
  await DB.put('sims', { id: 'sim' + Date.now(), asig: s.asig, fecha: new Date().toISOString(), n: s.qs.length, aciertos: 0, fallos: 0, blancos: s.resp.filter(r => !r.trim()).length, nota, dur: Date.now() - s.t0, desarrollo: true, porPregunta: per });
  for (const [i, q] of s.qs.entries()) await log({ t: 'redaccion', asig: s.asig, total: per[i], sim: true });
  toast(`Guardado: ${nota.toFixed(1)} sobre 10 (autoevaluación orientativa)`); location.hash = '#estadisticas';
};
