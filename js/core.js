/* Utilidades, repetición espaciada, calendario laboral y cifrado de copias. */
'use strict';

const U = {
  esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  /* Formato del temario: **negrita**, *cursiva*, <br>. Todo lo demás se escapa. */
  md(s) {
    const e = U.esc(s).replace(/&lt;br\s*\/?&gt;/g, '<br>');
    /* Marcas anidadas (**negrita con *cursiva***, ***x*** junto a **y**): se resuelven con una pila. */
    const T = { b: ['<strong>', '</strong>'], i: ['<em>', '</em>'] };
    let out = '', st = [];
    const close = k => { const j = st.lastIndexOf(k); const re = st.slice(j + 1); for (let x = st.length - 1; x >= j; x--) out += T[st[x]][1]; st = st.slice(0, j); re.forEach(r => { out += T[r][0]; st.push(r); }); };
    const open = k => { out += T[k][0]; st.push(k); };
    for (const part of e.split(/(\*{1,3})/)) {
      if (!/^\*+$/.test(part)) { out += part; continue; }
      const hb = st.includes('b'), hi = st.includes('i');
      if (part.length === 1) hi ? close('i') : open('i');
      else if (part.length === 2) hb ? close('b') : open('b');
      else if (hb && hi) { close(st[st.length - 1]); close(st[st.length - 1]); }
      else if (hb) { close('b'); open('i'); }
      else if (hi) { close('i'); open('b'); }
      else { open('b'); open('i'); }
    }
    if (!st.length) return out;
    return e.replace(/\*\*\*([^*]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>');
  },
  plain(s) { return String(s ?? '').replace(/<br\s*\/?>/g, '. ').replace(/\*+/g, '').replace(/\s+/g, ' ').trim(); },
  norm(s) { return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim(); },
  lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return p[n];
  },
  similar(a, b) { a = U.norm(a); b = U.norm(b); if (!a || !b) return 0; return 1 - U.lev(a, b) / Math.max(a.length, b.length); },
  /* Términos clave = fragmentos en negrita del texto modelo */
  keyTerms(s) {
    const out = []; const re = /\*\*([^*]+?)\*\*/g; let m;
    while ((m = re.exec(String(s ?? '')))) { const t = m[1].replace(/[«»"“”.,;:()]/g, ' ').trim(); if (t.length > 2 && t.split(' ').length <= 8) out.push(t); }
    return [...new Set(out)];
  },
  /* Cobertura: qué términos clave aparecen (aprox.) en la respuesta del alumno */
  coverage(answer, terms) {
    const a = ' ' + U.norm(answer) + ' ';
    const hit = terms.filter(t => {
      const words = U.norm(t).split(' ').filter(w => w.length > 3);
      if (!words.length) return a.includes(' ' + U.norm(t) + ' ');
      const found = words.filter(w => a.includes(w.slice(0, Math.max(4, w.length - 2))));
      return found.length / words.length >= 0.6;
    });
    return { hit, miss: terms.filter(t => !hit.includes(t)), pct: terms.length ? hit.length / terms.length : 0 };
  },
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  today() { return U.dayStr(new Date()); },
  dayStr(d) { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); },
  parseDay(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); },
  addDays(s, n) { const d = U.parseDay(s); d.setDate(d.getDate() + n); return U.dayStr(d); },
  diffDays(a, b) { return Math.round((U.parseDay(b) - U.parseDay(a)) / 864e5); },
  fmtDay(s, opt) { return U.parseDay(s).toLocaleDateString('es-ES', opt || { weekday: 'short', day: 'numeric', month: 'short' }); },
  words(s) { return String(s ?? '').split(/\s+/).filter(Boolean).length; }
};

/* ---------- Repetición espaciada adaptativa ----------
   Escalera inicial 1-3-7-14-30 días; a partir de ahí se multiplica por la facilidad.
   Notas: 0 = no lo sabía · 1 = incompleto / con dificultad · 2 = bien · 3 = fácil.
   «Dominado» exige dos recuperaciones correctas en días distintos y que la última sea correcta. */
const SRS = {
  LADDER: [1, 3, 7, 14, 30],
  ERRORS: [
    ['conceptual', 'Error conceptual'], ['terminologico', 'Error terminológico'], ['definicion', 'Olvido de definición'],
    ['confusion', 'Confusión entre instituciones'], ['historico', 'Error histórico'], ['aplicacion', 'Error de aplicación'],
    ['latin', 'Olvido de expresión latina'], ['incompleta', 'Respuesta incompleta'], ['intuicion', 'Acierto por intuición, sin dominio']
  ],
  fresh(id, asig, kind, ref) { return { id, asig, kind, ref, step: -1, ease: 2.3, interval: 0, due: null, reps: 0, lapses: 0, okDays: [], last: null, hist: [] }; },
  grade(it, g, errType) {
    const day = U.today();
    it.reps++; it.hist.push({ d: day, g, e: errType || null }); if (it.hist.length > 40) it.hist.shift();
    // «Acierto por intuición» cuenta como fallo parcial: no sube de escalón.
    if (errType === 'intuicion' && g >= 2) g = 1;
    if (g === 0) { it.lapses++; it.step = 0; it.ease = Math.max(1.3, it.ease - 0.2); it.okDays = []; }
    else if (g === 1) { it.step = Math.max(0, it.step); it.ease = Math.max(1.3, it.ease - 0.1); }
    else { it.step += g === 3 ? 2 : 1; if (g === 3) it.ease = Math.min(3, it.ease + 0.1); if (!it.okDays.includes(day)) it.okDays.push(day); if (it.okDays.length > 6) it.okDays.shift(); }
    if (it.step < SRS.LADDER.length) it.interval = SRS.LADDER[Math.max(0, it.step)];
    else it.interval = Math.round(Math.max(30, it.interval) * it.ease);
    if (g === 1) it.interval = Math.min(it.interval, 2);
    it.due = U.addDays(day, it.interval); it.last = day;
    return it;
  },
  mastered(it) { if (!it || !it.hist.length) return false; const lastOk = it.hist[it.hist.length - 1].g >= 2; return lastOk && it.okDays.length >= 2; },
  status(it) {
    if (!it || !it.reps) return 'nuevo';
    if (SRS.mastered(it)) return 'dominado';
    const l = it.hist[it.hist.length - 1];
    return l.g >= 2 ? 'aprendiendo' : 'debil';
  },
  isDue(it, day) { return it && it.due && it.due <= (day || U.today()); }
};

/* ---------- Calendario laboral 7/7 ---------- */
const Cal = {
  /* Valores neutros: los datos personales (turno, vacaciones, exámenes) llegan en el paquete privado, nunca en el código público. */
  DEFAULTS: { cicloInicio: null, vacaciones: [], examenes: [], examenesProvisional: true },
  type(day, cfg) {
    for (const e of cfg.examenes) if (e.d === day) return 'examen';
    if (!cfg.cicloInicio) return 'libre';
    for (const [a, b] of cfg.vacaciones) if (day >= a && day <= b) return 'vacaciones';
    const k = ((U.diffDays(cfg.cicloInicio, day) % 14) + 14) % 14;
    return k < 7 ? 'noche' : k === 7 ? 'salida' : 'libre';
  },
  /* Minutos objetivo del día. Noches: carga ligera para no restar sueño. */
  budget(t) { return { libre: 180, vacaciones: 180, noche: 25, salida: 30, examen: 30 }[t]; },
  label(t) { return { libre: 'Semana libre', vacaciones: 'Vacaciones', noche: 'Semana de noches', salida: 'Salida de la última noche: primero dormir', examen: 'Día de examen' }[t]; }
};

/* ---------- Cifrado opcional de copias (AES-GCM + PBKDF2) ---------- */
const Crypt = {
  async key(pass, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },
  b64(buf) { let s = ''; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s); },
  unb64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); },
  async encrypt(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await Crypt.key(pass, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    return { formato: 'derecho-uned-copia-cifrada', version: 1, salt: Crypt.b64(salt), iv: Crypt.b64(iv), datos: Crypt.b64(ct) };
  },
  async decrypt(env, pass) {
    const k = await Crypt.key(pass, Crypt.unb64(env.salt));
    try { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Crypt.unb64(env.iv) }, k, Crypt.unb64(env.datos)); return JSON.parse(new TextDecoder().decode(pt)); }
    catch { throw new Error('Contraseña incorrecta o archivo dañado.'); }
  }
};
