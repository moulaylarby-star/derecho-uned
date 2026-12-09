/* Temario desarrollado: lectura del tema por pestañas, marcas de estudio y lectura en voz alta. */
'use strict';

/* HTML de los programas: se limpia y solo se dejan etiquetas de texto, sin atributos peligrosos. */
const SAFE_TAGS = new Set(['P','B','STRONG','I','EM','U','S','DEL','SUP','SUB','SMALL','BR','UL','OL','LI','TABLE','THEAD','TBODY','TR','TD','TH','CAPTION','H3','H4','H5','BLOCKQUOTE','SPAN','DIV','ASIDE','CITE','DL','DT','DD','HR','FIGURE','FIGCAPTION','MARK']);
function safeHtml(html) {
  const doc = new DOMParser().parseFromString('<div>' + String(html || '') + '</div>', 'text/html');
  const walk = el => { for (const c of [...el.children]) { if (!SAFE_TAGS.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; } for (const a of [...c.attributes]) if (!['class', 'colspan', 'rowspan'].includes(a.name)) c.removeAttribute(a.name); walk(c); } };
  const root = doc.body.firstChild; walk(root); return root.innerHTML;
}
const htmlText = h => { const d = new DOMParser().parseFromString('<div>' + String(h || '') + '</div>', 'text/html'); return d.body.textContent.replace(/\s+/g, ' ').trim(); };
function renderBlock(b) {
  const md = U.md;
  switch (b.t) {
    case 'html': return `<div class="rich">${safeHtml(b.x)}</div>`;
    case 'art': return `<div class="def art"><p class="term">${md(b.num)}</p><p>${md(b.x)}</p></div>`;
    case 'p': return `<p>${md(b.x)}</p>`;
    case 'llano': return `<aside class="llano"><b>En palabras sencillas</b><p>${md(b.x)}</p></aside>`;
    case 'h': return `<h${Math.min(5, (b.n || 3) + 1)} class="sub">${md(b.x)}</h${Math.min(5, (b.n || 3) + 1)}>`;
    case 'def': return `<div class="def"><p class="term">${md(b.term)}</p><p>${md(b.manual)}</p>${b.llano ? `<p class="llano-in"><b>Dicho de otro modo:</b> ${md(b.llano)}</p>` : ''}</div>`;
    case 'tabla': return `<figure class="tbl">${b.titulo ? `<figcaption>${md(b.titulo)}</figcaption>` : ''}<div class="scroll"><table>${b.cab ? `<thead><tr>${b.cab.map(c => `<th>${md(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${b.filas.map(r => `<tr>${r.map(c => `<td>${md(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${b.fuente ? `<p class="src">${md(b.fuente)}</p>` : ''}</figure>`;
    case 'ojo': return `<aside class="ojo"><b>${md(b.titulo || 'No confundir')}</b><p>${md(b.x)}</p></aside>`;
    case 'cita': return `<blockquote><p>${md(b.x)}</p>${b.fuente ? `<cite>${md(b.fuente)}</cite>` : ''}</blockquote>`;
    case 'ul': return `<ul>${b.items.map(i => `<li>${md(i)}</li>`).join('')}</ul>`;
    case 'ol': return `<ol>${b.items.map(i => `<li>${md(i)}</li>`).join('')}</ol>`;
    case 'sintesis': return `<aside class="sintesis"><b>${md(b.titulo || 'Síntesis')}</b><ul>${b.items.map(i => `<li>${md(i)}</li>`).join('')}</ul></aside>`;
    case 'pasos': return `<div class="pasos">${b.items.map(i => `<div><b>${md(i.titulo)}</b><p>${md(i.x)}</p></div>`).join('')}</div>`;
    case 'nota': { const lab = { manual: 'Nota del manual', rocio: 'Apuntes de Rocío', ocr: 'Aviso de escaneo', discrepancia: 'Discrepancia entre fuentes', errata: 'Errata detectada', laguna: 'Laguna en las fuentes' }[b.clase] || 'Nota'; return `<aside class="nota ${b.clase}"><b>${lab}${b.titulo ? ': ' + md(b.titulo) : ''}</b><p>${md(b.x)}</p></aside>`; }
    case 'ejemplo': return `<aside class="ejemplo"><b>Ejemplo</b><p>${md(b.x)}</p></aside>`;
    default: return b.x ? `<p>${md(b.x)}</p>` : '';
  }
}
function blockText(b) {
  const P = U.plain;
  switch (b.t) {
    case 'def': return `${P(b.term)}. ${P(b.manual)}`;
    case 'tabla': return `${P(b.titulo || 'Cuadro')}. ` + b.filas.map(r => r.map(P).join(', ')).join('. ');
    case 'ul': case 'ol': case 'sintesis': return (b.titulo ? P(b.titulo) + '. ' : '') + b.items.map(P).join('. ');
    case 'pasos': return b.items.map(i => P(i.titulo) + '. ' + P(i.x)).join(' ');
    case 'ojo': return 'No confundir. ' + P(b.x);
    case 'nota': return '';
    case 'html': return htmlText(b.x);
    case 'art': return `${P(b.num)}. ${P(b.x)}`;
    default: return P(b.x);
  }
}

const TEMA_TABS = [['explicacion', 'Explicación'], ['esquema', 'Esquema'], ['terminos', 'Términos'], ['latin', 'Latín'], ['autoeval', 'Comprobación'], ['practica', 'Práctica'], ['test', 'Test'], ['fuentes', 'Fuentes']];
async function vTema(asig, n, apId, tab) {
  const p = S.packs[asig]; if (!p) { location.hash = '#asig/' + asig; return; }
  const t = p.temas.find(x => x.n === n); if (!t) { location.hash = '#asig/' + asig; return; }
  tab = TEMA_TABS.some(x => x[0] === apId) ? apId : (tab || 'explicacion');
  const prev = p.temas.find(x => x.n === n - 1), next = p.temas.find(x => x.n === n + 1);
  view().innerHTML = `<a class="back" href="#asig/${asig}">‹ ${U.esc(p.nombre)}</a>
   <header class="temahead"><p class="kicker">Tema ${t.n} · ${typeof t.unidad === 'number' ? 'Unidad ' + t.unidad : U.esc(t.unidad || '')} · ${U.esc(t.paginas)}</p><h1>${U.esc(t.titulo)}</h1><p class="muted small">${U.esc(t.autor || '')}</p>
   <div class="row wrap"><button class="btn sm" data-act="leerTema" data-asig="${asig}" data-n="${n}">Escuchar desde aquí</button><a class="btn sm" href="#videoteca/${asig}/${n}">Tutorías sobre este tema</a></div></header>
   <nav class="tabs scroll">${TEMA_TABS.map(([k, l]) => `<a href="#tema/${asig}/${n}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>
   <div id="tabc"></div>
   <nav class="pager">${prev ? `<a href="#tema/${asig}/${prev.n}">‹ Tema ${prev.n}</a>` : '<span></span>'}${next ? `<a href="#tema/${asig}/${next.n}">Tema ${next.n} ›</a>` : '<span></span>'}</nav>`;
  const c = $('#tabc');
  if (tab === 'explicacion') {
    c.innerHTML = `${t.objetivos || t.resumen || t.excluido ? `<section class="card intro">${t.objetivos ? `<h2>Objetivos</h2><p>${U.md(t.objetivos)}</p>` : ''}${t.resumen ? `<details><summary>Resumen del tema</summary><p>${U.md(t.resumen)}</p></details>` : ''}${t.excluido ? `<aside class="ojo"><b>Lo que no entra en examen</b><p>${U.md(t.excluido)}</p></aside>` : ''}</section>` : ''}
    ${t.apartados.map((ap, i) => { const pr = S.progress.get(apKey(asig, n, ap.id)) || {};
      return `<section class="apartado ${ap.examen === 'no' ? 'fuera' : ''}" id="ap-${U.esc(ap.id)}" data-ap="${U.esc(ap.id)}"><h2 class="${ap.nivel > 1 ? 'n' + ap.nivel : ''}">${U.esc(ap.id)}. ${U.md(ap.titulo)}</h2>${ap.examen === 'no' ? '<p><span class="tag debil">No entra en examen</span></p>' : ''}${ap.fuente === 'lex' ? '<p><span class="tag warn">Apuntes de alumno · pendiente de verificar con el manual</span></p>' : ap.fuente === 'manual' ? '<p><span class="tag dominado">Redactado sobre el manual</span></p>' : ap.fuente === 'externo' ? '<p><span class="tag warn">Complementario externo · no es tu manual · no cuenta para el progreso</span></p>' : ''}${ap.ref ? `<p class="src">${U.esc(ap.ref)}</p>` : ''}
       ${ap.fuente === 'externo' ? `<details class="externo"><summary>Abrir la lectura complementaria</summary><div class="texto">${ap.bloques.map((b, bi) => `<div data-b="${i}.${bi}">${renderBlock(b)}</div>`).join('')}</div></details></section>` : `<div class="texto">${ap.bloques.map((b, bi) => `<div data-b="${i}.${bi}">${renderBlock(b)}</div>`).join('')}</div>
       <div class="marca"><button class="btn sm ${pr.estudiado ? 'ok' : ''}" data-act="marcaAp" data-asig="${asig}" data-n="${n}" data-ap="${U.esc(ap.id)}">${pr.estudiado ? '✓ Estudiado' : 'Marcar como estudiado'}</button>
       <span class="seg">¿Lo has entendido? <button class="chip ${pr.comprendido === 'si' ? 'on' : ''}" data-act="comprAp" data-v="si" data-asig="${asig}" data-n="${n}" data-ap="${U.esc(ap.id)}">Sí</button><button class="chip ${pr.comprendido === 'dudas' ? 'on' : ''}" data-act="comprAp" data-v="dudas" data-asig="${asig}" data-n="${n}" data-ap="${U.esc(ap.id)}">Tengo dudas</button></span></div></section>`}`; }).join('')}`;
    Timer.begin(asig, 'lectura');
    if (apId && !TEMA_TABS.some(x => x[0] === apId)) { const el = document.getElementById('ap-' + apId); if (el) setTimeout(() => el.scrollIntoView(), 30); }
    // Guarda por dónde vas (para «Continuar» y el modo trayecto).
    const obs = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { const ap = e.target.dataset.ap; saveProgress({ id: 'pos', asig, tema: n, ap }); } }, { rootMargin: '-40% 0px -55% 0px' });
    $$('.apartado', c).forEach(s => obs.observe(s));
  } else if (tab === 'esquema') {
    c.innerHTML = `<section class="card"><h2>Esquema</h2><p class="muted small">Complemento: no sustituye a la explicación.</p>${typeof t.esquema === 'string' ? `<div class="rich esq">${safeHtml(t.esquema)}</div>` : `<ol class="esq">${(t.esquema || []).map(e => `<li>${U.md(e.x)}${e.sub && e.sub.length ? `<ul>${e.sub.map(s => `<li>${U.md(s)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>`}</section>
     ${t.apartados.flatMap(a => a.bloques.filter(b => b.t === 'sintesis')).map(renderBlock).join('')}`;
  } else if (tab === 'terminos') {
    const defs = t.apartados.flatMap(a => a.bloques.filter(b => b.t === 'def').map(b => ({ b, a })));
    const ojos = t.apartados.flatMap(a => a.bloques.filter(b => b.t === 'ojo' || (b.t === 'html' && b.x.includes('class="ojo"'))).map(b => ({ b, a })));
    const glo = (p.glosario || []).filter(g => g.tema === n);
    c.innerHTML = `<section class="card"><h2>Terminología del tema (${defs.length + glo.length})</h2><div class="row"><a class="btn sm" href="#terminologia/${asig}/${n}">Entrenar estos términos</a></div>
     ${defs.map(({ b, a }) => { const u = S.cat[asig].find(x => x.kind === 'def' && x.tema === n && x.ap === a.id && x.term === b.term); const st = u ? SRS.status(S.items.get(u.id)) : 'nuevo'; return `<div class="def"><p class="term">${U.md(b.term)} <span class="tag ${st}">${st}</span></p><p>${U.md(b.manual)}</p><p class="src">Apartado ${U.esc(a.id)}</p></div>`; }).join('')}
     ${glo.length ? `<h3>${glo[0].articulo ? 'Artículos del tema' : 'Glosario'}</h3><dl class="glo">${glo.map(g => `<dt>${U.md(g.t)}</dt><dd>${U.md(g.d)}</dd>`).join('')}</dl>` : ''}</section>
     <section class="card"><h2>Conceptos que se confunden y errores frecuentes (${ojos.length})</h2>${ojos.map(({ b, a }) => `${renderBlock(b)}<p class="src">Apartado ${U.esc(a.id)}</p>`).join('')}</section>`;
  } else if (tab === 'latin') {
    const L = (p.latin || []).filter(l => l.temas.includes(n));
    c.innerHTML = `<section class="card"><h2>Latín y otras locuciones del tema</h2>${L.length ? L.map(latCard).join('') : '<p class="muted">Este tema no contiene locuciones latinas en tus materiales.</p>'}<p class="muted small">Locuciones presentes en el temario; la traducción y la explicación son elaboradas por Claude.</p></section>`;
  } else if (tab === 'autoeval') {
    c.innerHTML = `<section class="card"><h2>Comprobación del aprendizaje</h2><p class="muted small">${t.autoeval.length ? (t.autoeval.some(q => q.real) ? `Primero, las ${t.autoeval.filter(q => q.real).length} preguntas que han caído en exámenes reales; después, las de repaso elaboradas sobre el manual.` : 'Preguntas de repaso elaboradas sobre el manual.') + ' Escribe tu respuesta antes de mirar la orientación.' : 'Este tema no tiene preguntas de comprobación.'}</p>
    ${t.autoeval.map((q, i) => [q, i]).sort((a, b) => (b[0].real ? 1 : 0) - (a[0].real ? 1 : 0)).map(([q, i]) => `<details class="ae${q.real ? ' real' : ''}"><summary>${U.md(q.q)}</summary><a class="btn sm" href="#respuestas/${asig}/ae:${n}:${i}">Responder y corregir</a><p class="src">${U.esc(q.ref || '')}</p><details><summary>Ver orientación</summary><p>${U.md(q.orientacion)}</p></details></details>`).join('')}</section>`;
  } else if (tab === 'practica') {
    const cs = (p.casos || []).filter(x => x.tema === n);
    c.innerHTML = `<section class="card"><h2>${cs.some(x => x.tipo === 'comentario') ? 'Comentarios de texto' : 'Casos y supuestos prácticos'} (${cs.length})</h2>${cs.length ? cs.map((x, i) => `<a class="card link" href="#caso/${asig}/${(p.casos).indexOf(x)}"><h3>${U.esc(x.titulo)}</h3><p class="muted small">${U.esc(x.origen)}${(S.progress.get('caso:' + asig + ':' + (p.casos).indexOf(x)) || {}).hecho ? ' · ✓ trabajado' : ''}</p></a>`).join('') : '<p class="muted">No hay casos ni textos para este tema en tus materiales.</p>'}</section>`;
  } else if (tab === 'test') {
    TestTema.start(c, asig, n);
  } else if (tab === 'fuentes') {
    const inc = (p.incidencias || []).filter(i => { const tx = i.tit + ' ' + i.x; return new RegExp('Tema ' + n + '\\b').test(tx) || !/Tema \d+\b/.test(tx); });
    c.innerHTML = `<section class="card"><h2>Fuentes</h2><p><b>Manual:</b> ${U.md(p.fuente.manual)} — ${U.esc(t.paginas)}</p><p><b>Contraste:</b> ${U.md(p.fuente.apuntes || '—')}</p><p><span class="tag dominado">${U.esc(p.fuente.estado)}</span></p><p class="muted small">${U.esc(p.fuente.nota)}</p>
     <h3>Bibliografía citada en el tema</h3><ul>${(t.referencias || []).map(r => `<li>${U.md(r)}</li>`).join('')}</ul></section>
     <section class="card"><h2>Incidencias detectadas en las fuentes</h2>${inc.length ? inc.map(i => `<aside class="nota ${i.tipo}"><b>${U.md(i.tit)}</b><p>${U.md(i.x)}</p></aside>`).join('') : '<p class="muted">Ninguna específica de este tema.</p>'}</section>`;
  }
}
function latCard(l) {
  return `<div class="lat"><p class="loc">${U.esc(l.loc)}${l.otra ? ` <span class="tag">${U.esc(l.otra)}</span>` : ''}</p>${l.tr ? `<p><b>Traducción:</b> ${U.esc(l.tr)}</p>` : ''}<p>${U.md(l.sig)}</p>${l.dif ? `<p class="muted"><b>Diferencias:</b> ${U.esc(l.dif)}</p>` : ''}<p class="src">${[l.inst, l.temas && l.temas.length ? 'tema ' + l.temas.join(', ') : '', l.donde ? `aparece en «${U.esc(U.plain(l.donde.apartado))}»` : ''].filter(Boolean).map(U.esc).join(' · ')}</p></div>`;
}
/* ---------- Caso práctico o comentario de texto ---------- */
function vCaso(asig, i) {
  const p = S.packs[asig]; const x = p && p.casos[+i]; if (!x) { location.hash = '#asig/' + asig; return; }
  view().innerHTML = `<a class="back" href="#tema/${asig}/${x.tema}/practica">‹ Tema ${x.tema}</a><section class="card"><p class="kicker">${x.tipo === 'comentario' ? 'Comentario de texto' : 'Caso práctico'} · tema ${x.tema}</p><h1>${U.esc(x.titulo)}</h1>${x.fuente ? `<p class="src">${safeHtml(x.fuente)}</p>` : ''}
   <blockquote><p>${U.md(x.caso)}</p></blockquote>${x.pregunta ? `<p><b>${U.md(x.pregunta).replace(/\n/g, '<br>')}</b></p>` : ''}
   ${x.pistas ? `<details><summary>Pistas (antes de escribir)</summary><ul>${x.pistas.map(h => `<li>${safeHtml(h)}</li>`).join('')}</ul></details>` : ''}
   ${x.tipo === 'comentario' && p.metodo && p.metodo.pasos ? `<details><summary>Método oficial de comentario</summary><div class="rich">${safeHtml(typeof p.metodo.pasos === 'string' ? p.metodo.pasos : (p.metodo.pasos || []).map(s => `<p><b>${s.t || s.titulo || ''}</b> ${s.x || s.html || s.d || ''}</p>`).join(''))}</div></details>` : ''}
   <textarea id="red" rows="12" placeholder="Escribe tu respuesta como en el examen"></textarea><p class="muted small" id="redw">0 palabras</p>
   <div class="row wrap"><button class="btn primary" data-act="casoVer" data-asig="${asig}" data-i="${i}">${x.solucion || x.solucionHtml ? 'Ver la solución y comparar' : 'Terminar'}</button><button class="btn" data-act="casoClaude" data-asig="${asig}" data-i="${i}">Copiar para corregir con Claude</button></div><div id="redfb"></div></section>`;
  $('#red').oninput = e => $('#redw').textContent = U.words(e.target.value) + ' palabras';
  Timer.begin(asig, 'practica');
}
Acts.casoVer = async b => {
  const p = S.packs[b.dataset.asig]; const x = p.casos[+b.dataset.i];
  await saveProgress({ id: 'caso:' + p.asig + ':' + b.dataset.i, hecho: true, fecha: U.today() });
  await log({ t: 'caso', asig: p.asig, tema: x.tema, i: +b.dataset.i, palabras: U.words($('#red').value) });
  $('#redfb').innerHTML = `<div class="feedback">${x.solucionHtml ? `<div class="model rich">${safeHtml(x.solucionHtml)}</div>` : x.solucion ? `<div class="model"><b>Solución</b><p>${U.md(x.solucion).replace(/\n/g, '<br>')}</p></div>` : '<p class="muted">Tus materiales no traen la solución de este caso. Usa «Copiar para corregir con Claude».</p>'}
   ${x.practicas ? `<h3>Para seguir practicando</h3><ul>${x.practicas.map(q => `<li>${safeHtml(q)}</li>`).join('')}</ul>` : ''}</div>`;
};
Acts.casoClaude = b => {
  const p = S.packs[b.dataset.asig]; const x = p.casos[+b.dataset.i];
  const txt = `Corrige mi ${x.tipo === 'comentario' ? 'comentario de texto' : 'resolución del caso práctico'} de ${p.nombre} (UNED). Señala errores conceptuales y terminológicos, omisiones y estructura, y muéstrame una respuesta modelo. No es una calificación oficial.\n\n${x.fuente ? 'Fuente: ' + htmlText(x.fuente) + '\n' : ''}Texto o hechos: ${U.plain(x.caso)}\n${x.pregunta ? 'Pregunta: ' + U.plain(x.pregunta) + '\n' : ''}\nMi respuesta:\n${$('#red').value}`;
  navigator.clipboard.writeText(txt).then(() => toast('Copiado. Pégalo en un chat con Claude.'), () => toast('No se ha podido copiar'));
};
Acts.marcaAp = async b => {
  const id = apKey(b.dataset.asig, +b.dataset.n, b.dataset.ap); const pr = S.progress.get(id) || { id };
  pr.estudiado = !pr.estudiado; pr.fecha = U.today(); await saveProgress(pr);
  b.classList.toggle('ok', pr.estudiado); b.textContent = pr.estudiado ? '✓ Estudiado' : 'Marcar como estudiado';
  if (pr.estudiado) { await log({ t: 'estudio', asig: b.dataset.asig, tema: +b.dataset.n, ap: b.dataset.ap }); toast('Sus términos entran en el repaso de hoy'); }
};
Acts.comprAp = async b => {
  const id = apKey(b.dataset.asig, +b.dataset.n, b.dataset.ap); const pr = S.progress.get(id) || { id };
  pr.comprendido = b.dataset.v; await saveProgress(pr);
  $$('[data-act=comprAp]', b.parentElement).forEach(x => x.classList.toggle('on', x === b));
  if (b.dataset.v === 'dudas') toast('Anotado: el apartado sale en «Temas pendientes»');
};

/* ---------- Lectura en voz alta (motor de voz del móvil) ---------- */
const TTS = {
  q: [], i: 0, on: false, el: null, onEnd: null,
  ok() { return 'speechSynthesis' in window; },
  voice() { const vs = speechSynthesis.getVoices(); return vs.find(v => v.name === S.ui.vozNombre) || vs.find(v => v.lang === 'es-ES' && v.localService) || vs.find(v => v.lang && v.lang.startsWith('es')) || null; },
  split(text) { const out = []; String(text).split(/(?<=[.;:!?])\s+/).forEach(s => { while (s.length > 220) { const k = s.lastIndexOf(',', 220) > 60 ? s.lastIndexOf(',', 220) + 1 : 220; out.push(s.slice(0, k)); s = s.slice(k); } if (s.trim()) out.push(s); }); return out; },
  /* items: [{text, el, mark}] — mark se llama al empezar cada bloque para guardar el punto */
  play(items, onEnd) {
    if (!TTS.ok()) { dialog('<h2>Sin lectura en voz alta</h2><p>Este navegador no ofrece síntesis de voz.</p>', [{ t: 'Cerrar' }]); return; }
    TTS.stop(); TTS.q = []; items.forEach(it => TTS.split(it.text).forEach((s, k) => TTS.q.push({ s, it, first: k === 0 })));
    TTS.i = 0; TTS.on = true; TTS.onEnd = onEnd; TTS.next(); TTS.bar(true);
  },
  next() {
    if (!TTS.on) return;
    if (TTS.i >= TTS.q.length) { TTS.stop(); if (TTS.onEnd) TTS.onEnd(); return; }
    const c = TTS.q[TTS.i];
    if (c.first) { if (TTS.el) TTS.el.classList.remove('speaking'); TTS.el = c.it.el || null; if (TTS.el) { TTS.el.classList.add('speaking'); TTS.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } if (c.it.mark) c.it.mark(); }
    const u = new SpeechSynthesisUtterance(c.s); u.lang = 'es-ES'; u.rate = S.ui.voz || 1; const v = TTS.voice(); if (v) u.voice = v;
    u.onend = () => { TTS.i++; TTS.next(); }; u.onerror = () => { TTS.i++; TTS.next(); };
    speechSynthesis.speak(u);
  },
  pause() { if (speechSynthesis.speaking && !speechSynthesis.paused) { speechSynthesis.pause(); return true; } speechSynthesis.resume(); return false; },
  stop() { TTS.on = false; if (TTS.ok()) speechSynthesis.cancel(); if (TTS.el) TTS.el.classList.remove('speaking'); TTS.bar(false); },
  bar(show) {
    let b = $('#ttsbar');
    if (!show) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'ttsbar'; document.body.appendChild(b); }
    b.innerHTML = `<button class="btn sm" data-act="ttsPause">Pausa</button><label>Velocidad <input type="range" min="0.7" max="1.8" step="0.1" value="${S.ui.voz}" id="ttsRate"> <b id="ttsRv">${S.ui.voz}×</b></label><button class="btn sm" data-act="ttsStop">Parar</button>`;
    $('#ttsRate').oninput = e => { S.ui.voz = +e.target.value; $('#ttsRv').textContent = S.ui.voz + '×'; DB.setSetting('ui', S.ui); };
  }
};
window.TTS = TTS;
Acts.ttsPause = b => { b.textContent = TTS.pause() ? 'Seguir' : 'Pausa'; };
Acts.ttsStop = () => TTS.stop();
/* Lee el tema desde el apartado guardado (o el visible) y guarda el punto bloque a bloque. */
function temaItems(asig, n, fromAp, fromB) {
  const t = S.packs[asig].temas.find(x => x.n === n); const items = []; let started = !fromAp;
  t.apartados.forEach((ap, i) => {
    if (ap.fuente === 'externo') return;
    if (!started && ap.id === fromAp) started = true; if (!started) return;
    items.push({ text: `Apartado ${ap.id}. ${U.plain(ap.titulo)}.`, el: document.getElementById('ap-' + ap.id), mark: () => saveProgress({ id: 'tts:' + asig, tema: n, ap: ap.id, b: 0 }) });
    ap.bloques.forEach((b, bi) => { if (ap.id === fromAp && fromB && bi < fromB) return; const tx = blockText(b); if (tx) items.push({ text: tx, el: document.querySelector(`[data-b="${i}.${bi}"]`), mark: () => saveProgress({ id: 'tts:' + asig, tema: n, ap: ap.id, b: bi }) }); });
  });
  return items;
}
Acts.leerTema = b => {
  const asig = b.dataset.asig, n = +b.dataset.n; const pos = S.progress.get('pos');
  const from = pos && pos.asig === asig && pos.tema === n ? pos.ap : null;
  if (!document.getElementById('ap-' + (from || '1'))) { location.hash = `#tema/${asig}/${n}/${from || ''}`; setTimeout(() => TTS.play(temaItems(asig, n, from)), 400); return; }
  TTS.play(temaItems(asig, n, from));
};
