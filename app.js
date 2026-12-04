// Seguimiento de Monografía IB — roles coordinador, docente y estudiante.
// Datos en Supabase (PostgreSQL). Ver README.md para instalarlo.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=33';
import { LANG, traducir, instalarPrefs, agregarEN, tr, trLineas, trHTML } from './i18n.js?v=33';

const $ = s => document.querySelector(s);
instalarPrefs();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MES = LANG === 'en' ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const LOC = LANG === 'en' ? 'en-US' : 'es-AR';
const SEM = { verde: 'En buen camino', amarillo: 'Requiere ajustes', rojo: 'Riesgo alto' };
const fdate = f => { if (!f) return { d: '–', m: '' }; const [y, m, d] = String(f).slice(0, 10).split('-'); return { d: Number(d), m: (MES.at(Number(m) - 1) || '') + ' ' + y }; };
const fcorta = f => { const x = fdate(f); return x.d + ' ' + x.m; };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const hm = m => { m = Math.round(m || 0); const h = Math.floor(m / 60); return (h ? h + ' h ' : '') + (m % 60 ? m % 60 + ' min' : (h ? '' : '0 min')); };
const show = id => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; };
const toast = t => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3800); };
const q = async p => { const { data, error } = await p; if (error) throw error; return data; };
const palabras = t => (String(t || '').trim().match(/\S+/g) || []).length;

const sb = window.__SB_MOCK__ || createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ---------- estado ---------- */
let rol = null, email = '', rolReal = null, emailReal = '', como = null, TIPOS = [], TT = {}, ORDEN = [], CRIT = [];
const alumnoActual = () => como && como.rol === 'estudiante' ? alumnos.find(x => x.id === como.id) : alumnos[0];
let alumnos = [], priv = {}, encuentros = [], reflex = [], props = {}, docentes = [], cuentas = {}, asigs = [], docAsig = {}, promos = [], hist = [], agenda = [], plazos = [], entregas = [], previstas = [], marcos = [], cargas = [], adminTab = 'docentes', selA = new Set(), CRITP = {}, LETRASP = {}, LETRASP_ES = {}, LETRASP_EN = {}, cambiosEnc = [], encF = 'todos', encQ = '', encOrden = 'desc', encOpen = null, encCtx = null, U = { verde_pct: 60, amarillo_pct: 40, naranja_pct: 20, aviso_dias: 7, amarillo_dias: 7, naranja_dias: 21, sin_encuentro_dias: 30 };
let filtroEstado = 'todos', sel = null, tab = 'seg', infA = null, borradorPI = null, piSucio = false, vista = 'reg', filtro = 'todos', filtroPanel = 'todos';
const esDoc = () => rol === 'docente' || rol === 'coordinador';
const nomDoc = e => { const d = docentes.find(x => x.email === e); return d ? (d.nombre || d.email) : (e || 'Sin docente'); };
const IDIOMAS = { es: 'Español', en: 'Inglés', fr: 'Francés', otro: 'Otro idioma' };
const nomAsig = c => (asigs.find(x => x.codigo === c) || {}).nombre || c || '';
const esTrans = c => !!(asigs.find(x => x.codigo === c) || {}).transdisciplinaria;
const nomPromo = c => (promos.find(x => x.codigo === c) || {}).nombre || '';
const promoFinalizada = c => !!(promos.find(x => x.codigo === c) || {}).finalizada;
const descAsig = a => !a.asignatura1 ? '' : a.itinerario === 'interdisciplinario' ? 'Interdisciplinaria: ' + nomAsig(a.asignatura1) + ' y ' + nomAsig(a.asignatura2) : nomAsig(a.asignatura1);
const activosDe = (em, excl) => alumnos.filter(a => a.supervisor === em && a.id !== excl && !promoFinalizada(a.promocion)).length;
const cubreDoc = (em, a1, a2) => { const s = docAsig[em]; return !!s && (s.has(a1) || (!!a2 && s.has(a2))); };
const cubreN = (em, a1, a2) => { const s = docAsig[em] || new Set(); return (a1 && s.has(a1) ? 1 : 0) + (a2 && s.has(a2) ? 1 : 0); };
// ¿Se le puede asignar este alumno a este docente? Mismas reglas que la base de datos.
function elegible(d, a1, a2, alumnoId, actual, asigIgual) {
  const n = activosDe(d.email, alumnoId), libre = d.cupo == null ? null : d.cupo - n;
  if (a1 && !cubreDoc(d.email, a1, a2)) return { ok: d.email === actual && !!asigIgual, motivo: a2 ? 'No cubre ninguna de las dos' : 'No cubre ' + nomAsig(a1), n };
  if (d.email === actual) return { ok: true, motivo: '', n };
  if (d.cupo == null) return { ok: false, motivo: 'Todavía no indicó su cupo', n };
  if (libre <= 0) return { ok: false, motivo: `Cupo completo (${n} de ${d.cupo})`, n };
  return { ok: true, motivo: '', n };
}
function gruposAsig(filtro) {
  const g = []; for (const x of asigs.filter(filtro)) { let u = g.at(-1); if (!u || u.grupo !== x.grupo) g.push(u = { grupo: x.grupo, items: [] }); u.items.push(x); } return g;
}
const diasDesde = f => f ? Math.floor((Date.now() - new Date(String(f).slice(0, 10) + 'T12:00:00')) / 864e5) : null;
const alumnosVis = () => como && como.rol === 'docente' ? alumnos.filter(a => a.supervisor === email) : rol !== 'coordinador' || filtro === 'todos' ? alumnos : filtro === 'sin' ? alumnos.filter(a => !a.supervisor) : alumnos.filter(a => a.supervisor === (filtro === 'mios' ? email : filtro));

const banda = (c, p) => p === null || p === undefined ? null : c.b.find(x => p >= x[0] && p <= x[1]);
const pv = (c, k) => { const v = c && c[k]; return v && v.p !== '' && v.p != null ? Number(v.p) : null; };
const tot = (c, C = CRIT) => C.reduce((s, x) => s + (pv(c, x.k) || 0), 0);
// Criterios de la promoción del alumno (si la promoción no tiene propios, los de la base).
const critDe = a => (a && a.promocion && CRITP[a.promocion] && CRITP[a.promocion].length) ? CRITP[a.promocion] : CRIT;
const critId = id => critDe(alumnos.find(x => x.id === id));
const totMax = C => C.reduce((t, x) => t + x.max, 0);
const DIAS = LANG === 'en' ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fHora = iso => { const d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const fDiaLargo = iso => { const d = new Date(iso); return (LANG === 'en' ? DIAS[d.getDay()] + ', ' + (MES[d.getMonth()] || '') + ' ' + d.getDate() : DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + (MES[d.getMonth()] || '')) + ' · ' + fHora(iso); };
const isoLocal = iso => { const d = new Date(iso); return { f: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), h: fHora(iso) }; };
const agDe = id => agenda.filter(x => x.alumno_id === id && x.estado !== 'cancelado').sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));
const tituloAg = x => x.adicional ? x.titulo : (TT[x.tipo] || TT.otra).t;
const traerAg = x => x.adicional ? String(x.traer || '').split('\n').map(t => t.trim()).filter(Boolean) : ((TT[x.tipo] || {}).pedir || []);
const finAg = x => new Date(new Date(x.inicio).getTime() + (Number(x.duracion_min) || 30) * 60000);
const vencidoAg = x => x.estado === 'programado' && finAg(x) < new Date();
const diasHasta = iso => { const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(iso); b.setHours(0, 0, 0, 0); return Math.round((b - a) / 864e5); };
const cuandoTxt = iso => { const n = diasHasta(iso), en = LANG === 'en'; return n === 0 ? (en ? 'today' : 'hoy') : n === 1 ? (en ? 'tomorrow' : 'mañana') : n > 1 && n < 7 ? (en ? 'on ' : 'el ') + DIAS[new Date(iso).getDay()] : (en ? 'on ' : 'el ') + fDiaLargo(iso).split(' · ')[0]; };
const encDe = id => encuentros.filter(e => e.alumno_id === id).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado).localeCompare(String(a.creado)));
const histCrit = id => encDe(id).filter(e => e.crit).slice().reverse();

/* ---------- inicio de sesión ---------- */
function fail(t) { $('#loadMsg').textContent = t; show('sLoad'); }
function msgAuth(e) {
  const m = String(e && e.message || '');
  if (/Invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/not confirmed/i.test(m)) return 'Todavía no confirmaste tu correo. Revisá tu bandeja de entrada (y el correo no deseado).';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene una cuenta. Usá “Ingresar” u “Olvidé mi contraseña”.';
  if (/Password should be/i.test(m)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/different from the old/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la provisoria.';
  if (/email rate limit/i.test(m)) return 'No se pudo enviar el correo: ya se mandaron demasiados correos en la última hora. Probá de nuevo en una hora o pedile ayuda a la coordinación.';
  if (/rate limit|too many/i.test(m) || (e && e.status === 429)) return 'Demasiados intentos seguidos. Esperá 5 minutos y probá una sola vez.';
  if (/security purposes.*after (\d+) seconds/i.test(m)) return 'Esperá ' + m.match(/after (\d+) seconds/i)[1] + ' segundos antes de pedir otro correo.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'Ese correo no es válido. Revisá que esté bien escrito.';
  return 'No se pudo completar. ' + m;
}
const volver = () => location.origin + location.pathname;
/* ---------- ingreso, alta y recuperación de contraseña ---------- */
let modo = 'entrar', esperaReenvio = 0;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TXT = {
  entrar: { titulo: 'Ingresar', intro: '', btn: 'Ingresar', wait: 'Ingresando…', alt: '¿Primera vez? <button type="button" class="link" data-modo="crear">Crear cuenta</button>' },
  crear: { titulo: 'Crear cuenta', intro: 'Usá el mismo correo con el que te cargó tu docente o la coordinación.', btn: 'Crear cuenta', wait: 'Creando cuenta…', alt: '¿Ya tenés cuenta? <button type="button" class="link" data-modo="entrar">Ingresar</button>' },
  recuperar: { titulo: 'Recuperar contraseña', intro: 'Escribí tu correo y te mandamos un enlace para elegir una contraseña nueva.', btn: 'Enviar enlace', wait: 'Enviando enlace…', alt: '<button type="button" class="link" data-modo="entrar">Volver a ingresar</button>' }
};
function aviso(tipo, html, acciones) {
  const m = $('#authMsg');
  if (!tipo) { m.hidden = true; m.innerHTML = ''; return; }
  const ic = { err: '!', ok: '✓', info: 'i' }[tipo];
  m.className = 'amsg ' + tipo; m.hidden = false;
  m.innerHTML = `<span class="ic" aria-hidden="true">${ic}</span><div>${html}${acciones && acciones.length ? '<div class="aacts">' + acciones.map((a, k) => `<button type="button" class="btn sm" data-aacc="${k}">${esc(a.t)}</button>`).join('') + '</div>' : ''}</div>`;
  (acciones || []).forEach((a, k) => { m.querySelector(`[data-aacc="${k}"]`).onclick = a.fn; });
  m.focus({ preventScroll: true }); m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function errCampo(id, t) { $('#fe' + id).textContent = t || ''; const inp = $('#l' + id); if (inp) inp.setAttribute('aria-invalid', t ? 'true' : 'false'); }
function limpiarCampos() { ['Email', 'Pass', 'Pass2'].forEach(k => errCampo(k)); }
function setModo(m, mantenerAviso, enfocar) {
  modo = m; const t = TXT[m];
  $('#authTitulo').textContent = t.titulo; $('#authIntro').textContent = t.intro; $('#authIntro').hidden = !t.intro;
  $('#bAuth').textContent = t.btn; $('#authAlt').innerHTML = t.alt;
  $('#rowPass').hidden = m === 'recuperar'; $('#rowPass2').hidden = m !== 'crear'; $('#hPass').hidden = m !== 'crear'; $('#bForgot').hidden = m !== 'entrar';
  $('#lPass').autocomplete = m === 'crear' ? 'new-password' : 'current-password';
  $('#fAuth').hidden = false; $('#authEstado').hidden = true; $('#authAlt').hidden = false;
  for (const x of ['#authTitulo', '#authIntro']) $(x).classList.remove('oculto');
  limpiarCampos(); if (!mantenerAviso) aviso();
  if (enfocar) (($('#lEmail').value && m !== 'recuperar') ? $('#lPass') : $('#lEmail')).focus();
}
// Pantallas de estado que reemplazan al formulario (correo enviado, cuenta no habilitada).
function estado(html) {
  $('#fAuth').hidden = true; $('#authAlt').hidden = true; $('#authTitulo').classList.add('oculto'); $('#authIntro').classList.add('oculto'); aviso();
  const e = $('#authEstado'); e.innerHTML = html; e.hidden = false;
  const h = e.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus(); }
}
async function conBoton(btn, textoEspera, fn) {
  const t = btn.textContent; btn.disabled = true; btn.textContent = textoEspera; btn.setAttribute('aria-busy', 'true');
  try { await fn(); } finally { btn.disabled = false; btn.textContent = t; btn.removeAttribute('aria-busy'); }
}
function validar() {
  limpiarCampos();
  const em = $('#lEmail').value.trim().toLowerCase(), pw = $('#lPass').value, pw2 = $('#lPass2').value;
  let ok = true;
  if (!em) { errCampo('Email', 'Escribí tu correo.'); ok = false; }
  else if (!EMAIL_RE.test(em)) { errCampo('Email', 'Ese correo no parece válido. Revisá que tenga @ y el dominio (por ejemplo, nombre@dover.edu.ar).'); ok = false; }
  if (!pw) { errCampo('Pass', 'Escribí tu contraseña.'); ok = false; }
  else if (modo === 'crear' && pw.length < 8) { errCampo('Pass', `Tiene ${pw.length} caracteres. Necesita al menos 8.`); ok = false; }
  if (modo === 'crear' && pw && pw.length >= 8 && pw !== pw2) { errCampo('Pass2', 'Las dos contraseñas no coinciden.'); ok = false; }
  if (!ok) { const f = $('#fAuth [aria-invalid="true"]'); if (f) f.focus(); }
  return ok ? { em, pw } : null;
}
async function correoHabilitado(em) {
  try { return await q(sb.rpc('correo_habilitado', { p_email: em })); } catch (e) { return null; }
}
async function reenviar(em, btn) {
  const falta = Math.ceil((esperaReenvio - Date.now()) / 1000);
  if (falta > 0) { toast(`Esperá ${falta} segundos para pedir otro correo.`); return; }
  const hacer = async () => {
    try {
      await q(sb.auth.resend({ type: 'signup', email: em, options: { emailRedirectTo: volver() } }));
      esperaReenvio = Date.now() + 60000; toast('Correo reenviado a ' + em);
      if (btn) cuentaAtras(btn);
    } catch (er) { toast(msgAuth(er)); }
  };
  if (btn) await conBoton(btn, 'Reenviando…', hacer); else await hacer();
}
function cuentaAtras(btn) {
  const base = 'Reenviar correo';
  const tick = () => { const s = Math.ceil((esperaReenvio - Date.now()) / 1000); if (!btn.isConnected) return; if (s > 0) { btn.disabled = true; btn.textContent = `${base} (${s} s)`; setTimeout(tick, 1000); } else { btn.disabled = false; btn.textContent = base; } };
  tick();
}
function estadoCorreoEnviado(em, tipo) {
  const conf = tipo === 'signup';
  estado(`<div class="big" aria-hidden="true">✉</div>
    <h2>Revisá tu correo</h2>
    <p>Te mandamos un enlace a <b>${esc(em)}</b>.</p>
    <ol class="pasos">${conf
      ? '<li>Abrí el correo que te llegó de <b>Supabase Auth</b> (si no está, mirá en <b>correo no deseado</b>).</li><li>Tocá el enlace para confirmar tu correo.</li><li>Se abre esta página e ingresás directamente.</li>'
      : '<li>Abrí el correo que te llegó de <b>Supabase Auth</b> (si no está, mirá en <b>correo no deseado</b>).</li><li>Tocá el enlace para cambiar tu contraseña.</li><li>Se abre esta página para que elijas tu contraseña nueva.</li>'}</ol>
    <p class="hint">Puede tardar unos minutos. El enlace sirve una sola vez.</p>
    <div class="eacts">${conf ? '<button type="button" class="btn" id="eReenviar">Reenviar correo</button>' : ''}<button type="button" class="btn" id="eCorregir">Me equivoqué de correo</button><button type="button" class="btn pri" id="eVolver">${conf ? 'Ya confirmé: ingresar' : 'Volver a Ingresar'}</button></div>`);
  if (conf) { const b = $('#eReenviar'); b.onclick = () => reenviar(em, b); if (esperaReenvio > Date.now()) cuentaAtras(b); }
  $('#eCorregir').onclick = () => { setModo(conf ? 'crear' : 'recuperar'); $('#lEmail').value = em; $('#lEmail').focus(); $('#lEmail').select(); };
  $('#eVolver').onclick = () => { setModo('entrar'); $('#lEmail').value = em; $('#lPass').value = ''; $('#lPass').focus(); };
}
function estadoNoHabilitada(em) {
  show('sLogin');
  estado(`<div class="big warn" aria-hidden="true">!</div>
    <h2>Tu cuenta todavía no está habilitada</h2>
    <p>Ingresaste con <b>${esc(em)}</b>, pero ese correo no está cargado en el registro de monografías.</p>
    <ul class="pasos"><li><b>Si sos estudiante:</b> pedile a tu docente que te cargue con este correo exacto.</li><li><b>Si sos docente:</b> pedíselo a la coordinación.</li><li>Cuando te carguen, volvé a ingresar con el mismo correo y la misma contraseña. No hace falta crear otra cuenta.</li></ul>
    <p class="hint">¿Te equivocaste de correo? Ingresá con el correo con el que te cargaron.</p>
    <div class="eacts"><button type="button" class="btn" id="eCopiar">Copiar mi correo</button><button type="button" class="btn pri" id="eVolver">Volver a Ingresar</button></div>`);
  $('#eCopiar').onclick = async () => { try { await navigator.clipboard.writeText(em); toast('Correo copiado: pegalo en el mensaje a tu docente'); } catch (e) { toast(em); } };
  $('#eVolver').onclick = () => { setModo('entrar'); $('#lEmail').value = em; $('#lPass').focus(); };
}

document.addEventListener('click', e => { const b = e.target.closest('[data-modo]'); if (b) setModo(b.dataset.modo, false, true); });
document.addEventListener('click', e => {
  const v = e.target.closest('.ver'); if (!v) return;
  const inp = document.getElementById(v.dataset.ver), mostrar = inp.type === 'password';
  inp.type = mostrar ? 'text' : 'password'; v.textContent = mostrar ? 'Ocultar' : 'Mostrar'; v.setAttribute('aria-pressed', mostrar); inp.focus();
});
['lEmail', 'lPass', 'lPass2'].forEach(id => $('#' + id).addEventListener('input', () => errCampo(id.slice(1))));

$('#fAuth').addEventListener('submit', async e => {
  e.preventDefault(); aviso();
  if (modo === 'recuperar') { await pedirRecuperacion(); return; }
  const v = validar(); if (!v) return;
  const { em, pw } = v, btn = $('#bAuth');
  if (modo === 'entrar') {
    await conBoton(btn, TXT.entrar.wait, async () => {
      try { const d = await q(sb.auth.signInWithPassword({ email: em, password: pw })); await entrar(d.session); }
      catch (er) {
        const m = String(er && er.message || '');
        if (/not confirmed/i.test(m)) aviso('err', '<b>Todavía no confirmaste tu correo.</b> Abrí el correo que te mandamos al crear la cuenta y tocá el enlace. Si no lo encontrás (mirá también en correo no deseado), pedí uno nuevo.', [{ t: 'Reenviar correo de confirmación', fn: ev => reenviar(em, ev.currentTarget) }]);
        else if (/Invalid login/i.test(m)) {
          const hab = await correoHabilitado(em);
          if (hab === false) aviso('err', `<b>Ese correo no está cargado en el registro.</b> Revisá que esté bien escrito. Si está bien, pedile a tu docente o coordinador que te cargue con este correo y volvé a intentar.`);
          else aviso('err', '<b>Correo o contraseña incorrectos.</b> Revisá la contraseña (podés tocar “Mostrar”). Si es tu primera vez, tenés que crear la cuenta.', [{ t: 'Crear cuenta', fn: () => setModo('crear', false, true) }, { t: 'Olvidé mi contraseña', fn: () => setModo('recuperar', false, true) }]);
        } else aviso('err', esc(msgAuth(er)));
      }
    });
    return;
  }
  await conBoton(btn, TXT.crear.wait, async () => {
    const hab = await correoHabilitado(em);
    if (hab === false) { aviso('err', `<b>Ese correo no está cargado en el registro.</b> Revisá que esté bien escrito. Si está bien, pedile a tu docente o coordinador que te cargue con este correo y volvé a intentar.`); errCampo('Email', 'Este correo no está en el registro.'); return; }
    try {
      const d = await q(sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: volver() } }));
      if (d && d.session) { await entrar(d.session); return; }
      if (d && d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0) {
        aviso('info', `<b>${esc(em)} ya tiene una cuenta.</b> No hace falta crearla de nuevo: ingresá con tu contraseña. Si no la recordás, pedí una nueva.`, [{ t: 'Ir a Ingresar', fn: () => { setModo('entrar', false); $('#lEmail').value = em; $('#lPass').value = ''; $('#lPass').focus(); } }, { t: 'Recuperar contraseña', fn: () => { setModo('recuperar'); $('#lEmail').value = em; pedirRecuperacion(); } }]);
        return;
      }
      esperaReenvio = Date.now() + 60000;
      estadoCorreoEnviado(em, 'signup');
    } catch (er) { aviso('err', esc(msgAuth(er))); }
  });
});
$('#bForgot').addEventListener('click', () => setModo('recuperar', false, true));
async function pedirRecuperacion() {
  aviso(); limpiarCampos();
  const em = $('#lEmail').value.trim().toLowerCase();
  if (!em) { errCampo('Email', 'Escribí tu correo.'); $('#lEmail').focus(); return; }
  if (!EMAIL_RE.test(em)) { errCampo('Email', 'Ese correo no parece válido. Revisá que tenga @ y el dominio.'); $('#lEmail').focus(); return; }
  await conBoton($('#bAuth'), TXT.recuperar.wait, async () => {
    const hab = await correoHabilitado(em);
    if (hab === false) { aviso('err', `<b>${esc(em)} no está cargado en el registro.</b> Revisá que esté bien escrito.`); errCampo('Email', 'Este correo no está en el registro.'); return; }
    try { await q(sb.auth.resetPasswordForEmail(em, { redirectTo: volver() })); estadoCorreoEnviado(em, 'recovery'); }
    catch (er) { aviso('err', esc(msgAuth(er))); }
  });
}
// Errores que llegan en el enlace del correo (por ejemplo, enlace vencido).
function erroresDelEnlace() {
  const p = new URLSearchParams((location.hash || '').replace(/^#/, '') + '&' + (location.search || '').replace(/^\?/, ''));
  const code = p.get('error_code') || p.get('error'), desc = p.get('error_description') || '';
  if (!code) return false;
  history.replaceState(null, '', volver());
  show('sLogin'); setModo('entrar');
  if (/otp_expired|expired|invalid/i.test(code + ' ' + desc)) aviso('err', '<b>El enlace del correo venció o ya se usó.</b> Cada enlace sirve una sola vez. Escribí tu correo y tu contraseña y tocá <b>Ingresar</b>: si la cuenta ya está confirmada, ingresás; si no, te ofrecemos reenviar el correo.');
  else aviso('err', '<b>El enlace no funcionó.</b> ' + esc(desc.replace(/\+/g, ' ')));
  return true;
}
$('#fNewPass').addEventListener('submit', async e => {
  e.preventDefault();
  const a = $('#np1').value, b = $('#np2').value;
  if (a !== b) { $('#eNewPass').textContent = 'Las dos contraseñas no coinciden.'; return; }
  try { await q(sb.auth.updateUser({ password: a, data: { debe_cambiar_clave: false } })); const { data } = await sb.auth.getSession(); toast('Contraseña actualizada'); await entrar(data.session); }
  catch (er) { $('#eNewPass').textContent = msgAuth(er); }
});
$('#bLogout').addEventListener('click', async () => { if (piSucio && !confirmarSalir()) return; await sb.auth.signOut(); location.reload(); });
function confirmarSalir() { toast('Tenés cambios sin guardar en tu pregunta. Guardalos o tocá “Salir” de nuevo.'); piSucio = false; return false; }

// Al entrar se vacían los campos de contraseña ocultos. Si quedan con texto, el navegador
// cree que cada guardado posterior es un nuevo ingreso y vuelve a ofrecer guardar la clave.
function limpiarClaves() {
  for (const id of ['lPass', 'lPass2', 'np1', 'np2']) { const i = document.getElementById(id); if (i) { i.value = ''; i.type = 'password'; } }
  document.querySelectorAll('[data-ver]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.textContent = 'Mostrar'; });
}
async function entrar(session) {
  if (!session) { show('sLogin'); return; }
  email = session.user.email;
  if (session.user.user_metadata && session.user.user_metadata.debe_cambiar_clave) {
    $('#npIntro').textContent = 'Ingresaste con una clave provisoria. Elegí tu contraseña nueva para seguir.';
    show('sNewPass'); return;
  }
  try { rol = await q(sb.rpc('mi_rol')); rolReal = rol; } catch (e) { fail('No se pudo verificar tu rol. Revisá que el esquema esté cargado en Supabase.'); return; }
  if (!rol) { const em = email; await sb.auth.signOut(); estadoNoHabilitada(em); return; }
  try { await cargar(); } catch (e) { fail('No se pudieron cargar los datos: ' + (e.message || e)); return; }
  email = String(email || '').toLowerCase(); rolReal = rol; emailReal = email; como = null;
  etiquetasRol();
  tab = esDoc() ? 'seg' : 'avance';
  vista = rol === 'coordinador' ? 'reportes' : 'reg';
  limpiarClaves();
  show('sApp'); render();
}

function etiquetasRol() {
  $('#roleChip').textContent = 'Rol: ' + { coordinador: 'Coordinador/a', docente: 'Docente', estudiante: 'Estudiante' }[rolReal];
  $('#appTitle').textContent = { coordinador: 'Seguimiento de Monografía · Coordinador/a', docente: 'Seguimiento de Monografía · Docente', estudiante: 'Mi Monografía' }[rol];
  const vc = $('#verComo'), av = $('#comoAviso');
  vc.hidden = rolReal !== 'coordinador';
  if (rolReal === 'coordinador') {
    const val = !como ? '' : como.rol === 'docente' ? 'd:' + como.email : 'a:' + como.id;
    vc.innerHTML = `<label for="verComoSel">Ver como</label><select id="verComoSel"><option value="">Coordinador/a</option><optgroup label="Docentes">${docentes.map(d => `<option value="d:${esc(d.email)}">${esc(d.nombre || d.email)}${d.email === emailReal ? ' (vos)' : ''}</option>`).join('')}</optgroup><optgroup label="Alumnos">${alumnos.map(a => `<option value="a:${esc(a.id)}">${esc(a.codigo)}${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''}</option>`).join('')}</optgroup></select>`;
    $('#verComoSel').value = val;
  }
  av.hidden = !como;
  if (como) {
    const quien = como.rol === 'docente' ? (nomDoc(como.email) + (como.email === emailReal ? ' (vos, como docente)' : ', docente')) : ((alumnos.find(a => a.id === como.id) || {}).codigo || '') + ', alumno';
    av.innerHTML = `<p>Estás viendo la página como <b>${esc(quien)}</b>.${como.rol === 'estudiante' ? ' Solo lectura: lo que escribe el alumno no se puede cambiar desde acá.' : ''}</p><button class="btn sm" type="button" data-como="">Volver a Coordinador/a</button>`;
  }
}
function verComo(val) {
  if (piSucio) piSucio = false;
  como = !val ? null : val.startsWith('d:') ? { rol: 'docente', email: val.slice(2) } : { rol: 'estudiante', id: val.slice(2) };
  rol = como ? como.rol : rolReal; email = como && como.rol === 'docente' ? como.email : emailReal;
  sel = null; filtro = 'todos'; borradorPI = null;
  tab = esDoc() ? 'seg' : 'avance'; vista = rol === 'coordinador' ? 'reportes' : 'reg';
  etiquetasRol(); render(); window.scrollTo({ top: 0 });
  toast(como ? 'Vista: ' + (como.rol === 'docente' ? 'docente' : 'alumno') : 'Volviste a Coordinador/a');
}

async function boot() {
  if (!window.__SB_MOCK__ && (SUPABASE_URL.includes('TU-PROYECTO') || SUPABASE_ANON_KEY.includes('PEG'))) { fail('Falta configurar config.js con los datos de tu proyecto de Supabase. Mirá el README.'); return; }
  sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') show('sNewPass'); });
  setModo('entrar');
  if (erroresDelEnlace()) return;
  const vieneDeConfirmar = /type=signup|type=email/.test(location.hash);
  const { data } = await sb.auth.getSession();
  if (location.hash.includes('type=recovery')) { show('sNewPass'); return; }
  if (data && data.session) { await entrar(data.session); if (vieneDeConfirmar && rol) toast('¡Listo! Tu correo quedó confirmado.'); }
  else show('sLogin');
}

/* ---------- datos ---------- */
async function cargar() {
  const [ti, cr, ni, al, en, es, rf, pp, dc, ai, da, pr, hi, ag, pz, cf, et, cp, mc, ci, crp, nip, lep, cec] = await Promise.all([
    q(sb.from('tipos_encuentro').select('*').order('orden')),
    q(sb.from('criterios').select('*').order('codigo')),
    q(sb.from('niveles_criterio').select('*').order('desde')),
    q(sb.from('alumnos').select('*').order('codigo')),
    q(sb.from('encuentros').select('*').order('fecha')),
    q(sb.from('estimaciones').select('*')),
    q(sb.from('reflexiones').select('*').order('fecha', { ascending: false })),
    q(sb.from('propuestas_pi').select('*')),
    q(sb.from('docentes').select('*').order('nombre')),
    q(sb.from('asignaturas_ib').select('*').order('orden')),
    q(sb.from('docente_asignaturas').select('*')),
    q(sb.from('promociones').select('*').order('codigo')),
    q(sb.from('historial_alumno').select('*').order('fecha', { ascending: false })),
    q(sb.from('agenda').select('*').order('inicio')),
    q(sb.from('plazos').select('*').order('fecha')),
    q(sb.from('configuracion').select('*')),
    q(sb.from('entregas').select('*')),
    q(sb.from('calificaciones_previstas').select('*').order('creado')),
    q(sb.from('marcos_evaluacion').select('*')),
    q(sb.from('carga_ib').select('*')),
    q(sb.from('criterios_promo').select('*').order('orden')),
    q(sb.from('niveles_promo').select('*').order('desde')),
    q(sb.from('letras_promo').select('*')),
    q(sb.from('encuentros_cambios').select('*').order('cuando'))]);
  cambiosEnc = cec;
  entregas = et; previstas = cp; marcos = mc; cargas = ci;
  CRITP = {}; LETRASP = {};
  const EN_ = LANG === 'en';
  for (const c of crp) (CRITP[c.promocion] = CRITP[c.promocion] || []).push({ k: String(c.codigo).trim(), n: EN_ && c.nombre_en ? c.nombre_en : c.nombre, max: c.puntaje_max, q: (EN_ && c.pregunta_en ? c.pregunta_en : c.pregunta) || '', o: c.orden,
    es: { n: c.nombre, q: c.pregunta || '' }, en: { n: c.nombre_en || '', q: c.pregunta_en || '' },
    b: nip.filter(n => n.promocion === c.promocion && String(n.criterio).trim() === String(c.codigo).trim()).sort((x, y) => x.desde - y.desde).map(n => [n.desde, n.hasta, EN_ && n.descriptor_en ? n.descriptor_en : n.descriptor, n.descriptor, n.descriptor_en || '']) });
  for (const k in CRITP) CRITP[k].sort((x, y) => x.o - y.o || x.k.localeCompare(y.k));
  LETRASP_ES = {}; LETRASP_EN = {};
  for (const l of lep) { (LETRASP[l.promocion] = LETRASP[l.promocion] || {})[l.letra] = EN_ && l.descriptor_en ? l.descriptor_en : l.descriptor; (LETRASP_ES[l.promocion] ||= {})[l.letra] = l.descriptor; (LETRASP_EN[l.promocion] ||= {})[l.letra] = l.descriptor_en || ''; }
  docentes = dc; asigs = ai; promos = pr; hist = hi; agenda = ag; plazos = pz;
  const um = cf.find(x => x.clave === 'umbrales_estado'); if (um && um.valor) U = { ...U, ...um.valor };
  docAsig = {}; for (const x of da) (docAsig[x.email] ||= new Set()).add(x.asignatura);
  TIPOS = ti.map(t => ({ k: t.codigo, t: t.nombre, d: t.descripcion, et: t.etapa || '', ob: t.obligatoria, pedir: t.pedir || [], preg: t.preguntas || [] }));
  if (LANG === 'en') {
    // Textos guardados en español (por ejemplo, lo pedido en cada encuentro) se traducen con los mismos datos.
    const m = {};
    for (const t of TIPOS) { const e = TIPOS_EN[t.k]; if (!e) continue; m[t.t] = e.t; m[t.d] = e.d; if (t.et) m[t.et] = e.et; (t.pedir || []).forEach((p, i) => { if (e.pedir[i]) m[p] = e.pedir[i]; }); (t.preg || []).forEach((p, i) => { if (e.preg[i]) m[p] = e.preg[i]; }); }
    for (const x of asigs) if (ASIG_EN[x.codigo]) m[x.nombre] = ASIG_EN[x.codigo];
    for (const c of cr) if (CRIT_EN[c.codigo.trim()]) { m[c.nombre] = CRIT_EN[c.codigo.trim()].n; if (c.pregunta) m[c.pregunta] = CRIT_EN[c.codigo.trim()].q; }
    agregarEN(m);
    TIPOS = TIPOS.map(t => TIPOS_EN[t.k] ? { ...t, ...TIPOS_EN[t.k] } : t); asigs = asigs.map(x => ({ ...x, nombre_es: x.nombre, nombre: ASIG_EN[x.codigo] || x.nombre, grupo: GRUPO_EN[x.grupo] || x.grupo }));
  }
  TT = Object.fromEntries(TIPOS.map(x => [x.k, x]));
  if (!TT.otra) TT.otra = LANG === 'en' ? { k: 'otra', ...TIPOS_EN.otra } : { k: 'otra', t: 'Otra consulta', d: 'Reunión de apoyo', et: '', pedir: [], preg: [] };
  ORDEN = TIPOS.filter(t => t.k !== 'otra').map(t => t.k);
  CRIT = cr.map(c => ({ k: c.codigo.trim(), n: c.nombre, max: c.puntaje_max, q: c.pregunta, b: ni.filter(n => n.criterio.trim() === c.codigo.trim()).map(n => [n.desde, n.hasta, n.descriptor]) }));
  if (LANG === 'en') CRIT = CRIT.map(c => CRIT_EN[c.k] ? { ...c, n: CRIT_EN[c.k].n, q: CRIT_EN[c.k].q } : c);
  alumnos = al;
  const porEnc = {};
  for (const x of es) { (porEnc[x.encuentro_id] ||= {})[x.criterio.trim()] = { p: x.puntaje, nota: x.comentario || '' }; }
  encuentros = en.map(e => ({ ...e, crit: porEnc[e.id] || null }));
  reflex = rf;
  props = Object.fromEntries(pp.map(p => [p.alumno_id, p]));
  priv = {};
  cuentas = {};
  if (rolReal === 'coordinador') { try { for (const c of await q(sb.rpc('estado_cuentas'))) cuentas[c.email] = c; } catch (e) { cuentas = null; } }
  if (rolReal === 'coordinador' || rolReal === 'docente') for (const p of await q(sb.from('alumnos_privado').select('*'))) priv[p.alumno_id] = p;
}
async function recargar() { try { await cargar(); render(); } catch (e) { toast('No se pudieron actualizar los datos.'); } }

/* ---------- piezas compartidas ---------- */
function escala(id) {
  const hechos = new Set(encDe(id).map(e => e.tipo)), next = ORDEN.find(k => !hechos.has(k));
  const etapas = []; for (const k of ORDEN) { const et = TT[k].et; const u = etapas.at(-1); if (u && u.et === et) u.n++; else etapas.push({ et, n: 1 }); }
  return {
    next, hechos,
    html: `<div class="stg" aria-hidden="true" style="grid-template-columns:${etapas.map(e => e.n + 'fr').join(' ')}">${etapas.map(e => `<span>${esc(e.et)}</span>`).join('')}</div>
  <div class="scale" aria-label="Avance de los seis encuentros"><div class="track"></div><ol style="grid-template-columns:repeat(${ORDEN.length},minmax(0,1fr))">${ORDEN.map(k => `<li class="${TT[k].ob ? 'ob ' : ''}${hechos.has(k) ? 'done' : k === next ? 'next' : ''}"><span class="st">${hechos.has(k) ? '✓' : k.toUpperCase()}</span><span class="lb">${esc(TT[k].t)}</span></li>`).join('')}</ol></div>`
  };
}
function siguiente(x, v) {
  if (v === null) return 'Todavía sin estimar.';
  if (!x.b || !x.b.length) return '';
  const i = x.b.findIndex(b => v >= b[0] && v <= b[1]);
  if (v === 0 || i < 0) return 'Para llegar al primer nivel: ' + x.b[0][2];
  if (i === x.b.length - 1) return v === x.max ? 'Estás en el nivel más alto: sostenelo hasta la versión final.' : 'Estás en el nivel más alto: reforzalo para llegar a ' + x.max + '.';
  const nb = x.b[i + 1];
  return 'Para subir al siguiente nivel (' + nb[0] + (nb[1] !== nb[0] ? '-' + nb[1] : '') + ' puntos): ' + nb[2];
}
function critHTML(id, paraAlumno) {
  const h = histCrit(id), CRIT = critId(id), TM = totMax(CRIT);
  if (!h.length) return `<div class="blk" style="margin-top:22px"><b>Criterios de evaluación</b><p class="hint">${paraAlumno ? 'Tu docente todavía no registró estimaciones.' : 'Todavía sin estimaciones. Al registrar un encuentro, completá la sección “Estimación de criterios”.'}</p></div>`;
  const last = h.at(-1).crit, prevOf = (i, k) => { for (let j = i - 1; j >= 0; j--) { const v = pv(h[j].crit, k); if (v !== null) return v; } return null; };
  const fila = (r, i) => `<tr class="${i === h.length - 1 ? 'last' : ''}"><td style="white-space:nowrap">${esc(fcorta(r.fecha))}</td><td>${esc((TT[r.tipo] || TT.otra).t)}</td>${CRIT.map(x => { const v = pv(r.crit, x.k), p = prevOf(i, x.k), d = v !== null && p !== null ? v - p : 0; return `<td class="n">${v === null ? '–' : v}${d > 0 ? ` <span class="up">+${d}</span>` : d < 0 ? ` <span class="dn">${d}</span>` : ''}</td>`; }).join('')}<td class="n">${tot(r.crit, CRIT)}/${TM}</td></tr>`;
  return `<div class="blk" style="margin-top:22px"><b>Evolución de los criterios · ${h.length} estimación${h.length === 1 ? '' : 'es'}</b>
  <div class="hscroll"><table class="crit"><thead><tr><th>Fecha</th><th>Encuentro</th>${CRIT.map(x => `<th style="text-align:right">${x.k} /${x.max}</th>`).join('')}<th style="text-align:right">Total</th></tr></thead><tbody>${h.map(fila).join('')}</tbody></table></div>
  <b style="margin-top:14px">${paraAlumno ? 'Dónde estás y cómo mejorar' : 'Última estimación: puntos, banda y descriptor de cada criterio'}</b>
  <div class="hscroll leible" data-leer-titulo="los criterios"><table class="crit"><tbody>${CRIT.map(x => { const v = pv(last, x.k), bd = banda(x, v), n = last[x.k] && last[x.k].nota; return `<tr><td><b style="display:inline;color:var(--ink)">${x.k}.</b> ${esc(x.n)}</td><td>${v === null ? '<span style="color:var(--mute)">Sin estimar</span>' : esc(bd ? bd[2] : 'No alcanza ningún nivel.')}${n ? '<br><span style="color:var(--mute)">Comentario: ' + esc(n) + '</span>' : ''}${v !== null && siguiente(x, v) ? '<br><span style="color:var(--acct)">' + esc(siguiente(x, v)) + '</span>' : ''}</td><td class="n" style="white-space:nowrap">${v === null ? '–' : v}/${x.max}${bd ? `<br><span class="hint">${bd[0] === bd[1] ? 'nivel ' + bd[0] : 'banda ' + bd[0] + '–' + bd[1]}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="hint">Estimación orientativa${paraAlumno ? ' de tu docente. No es tu nota: la monografía la evalúa un examinador del IB sobre ' + TM + ' puntos.' : '. No se envía al IB: la evaluación es externa.'}</p></div>`;
}
function encHTML(e, paraAlumno, o = {}) {
  const CRIT = critId(e.alumno_id);
  const cron = encDe(e.alumno_id).slice().sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)) || String(x.creado).localeCompare(String(y.creado)));
  const ix = cron.findIndex(x => x.id === e.id), prev = ix > 0 ? cron[ix - 1] : null, prevC = cron.slice(0, Math.max(ix, 0)).reverse().find(x => x.crit);
  const delta = k => { if (!prevC) return ''; const a = pv(e.crit, k), b = pv(prevC.crit, k); if (a == null || b == null) return ''; const d = a - b; return d > 0 ? ` <span class="up">↑${d}</span>` : d < 0 ? ` <span class="dn">↓${-d}</span>` : ' <span class="hint">=</span>'; };
  const camb = paraAlumno ? [] : cambiosEnc.filter(c => c.encuentro_id === e.id);
  const t = TT[e.tipo] || TT.otra, f = fdate(e.fecha);
  const link = /^https:\/\//.test(e.enlace || '') ? `<a href="${esc(e.enlace)}" target="_blank" rel="noopener">Enlace entregado</a>` : (e.enlace ? `<span class="chip">${esc(e.enlace)}</span>` : '');
  const blk = (l, v) => v ? `<div class="blk"><b>${l}</b><p>${esc(v)}</p></div>` : '';
  const ped = e.pedidos && Object.keys(e.pedidos).length ? `<div class="blk"><b>${paraAlumno ? 'Lo que se te pidió' : 'Pedido al alumno'}</b><p>${Object.entries(e.pedidos).map(([k, v]) => (v ? '✓ ' : '✗ ') + esc(k)).join('<br>')}</p></div>` : '';
  const cab = o.compacto ? '' : `<div class="date">${esc(f.d)}<small>${esc(f.m)}</small></div>`;
  return `<article class="ent ${t.ob ? 'ob' : ''} ${o.compacto ? 'compacto' : ''}">${cab}<div>
  ${o.compacto ? '' : `<h4>${esc(t.t)} <span class="chip">${esc(t.d)}</span>${t.ob ? '<span class="chip">Obligatoria</span>' : ''}${t.et ? '<span class="chip">' + esc(t.et) + '</span>' : ''}</h4>`}
  ${prev && prev.proximos ? `<div class="blk acordado"><b>Acordado en el encuentro anterior (${esc(fcorta(prev.fecha))})</b><p>${esc(prev.proximos)}</p></div>` : ''}
  ${e.crit ? `<div class="blk"><b>Criterios estimados${prevC ? ' · comparado con el ' + esc(fcorta(prevC.fecha)) : ''}</b><p>${CRIT.map(x => x.k + ' ' + (pv(e.crit, x.k) ?? '–') + '/' + x.max + delta(x.k)).join(' · ')} · Total ${tot(e.crit, CRIT)}/${totMax(CRIT)}${prevC ? (d => d > 0 ? ` <span class="up">↑${d}</span>` : d < 0 ? ` <span class="dn">↓${-d}</span>` : '')(tot(e.crit, CRIT) - tot(prevC.crit, CRIT)) : ''}</p></div>` : ''}
  ${ped}${blk('Temas tratados', e.temas)}${blk(paraAlumno ? 'Sugerencias y preguntas para seguir pensando' : 'Sugerencias y preguntas dadas', e.sugerencias)}
  ${(e.material || link) ? `<div class="blk"><b>Material entregado</b>${e.material ? `<p>${esc(e.material)}</p>` : ''}<div class="files">${link}</div></div>` : ''}
  ${blk('Próximos pasos' + (e.proxima_fecha ? ' · para el ' + fcorta(e.proxima_fecha) : ''), e.proximos)}
  ${camb.length ? `<div class="blk cambios"><b>Cambios después de registrarlo</b><ul>${camb.map(c => `<li>${esc(fcorta(String(c.cuando).slice(0, 10)))} ${esc(String(c.cuando).slice(11, 16))} · ${esc(c.quien ? nomDoc(c.quien) : 'Sin dato')}: ${esc((c.campos || []).join(', '))}</li>`).join('')}</ul></div>` : ''}
  ${paraAlumno ? '' : `<div class="foot"><span>${e.duracion_min ? esc(hm(e.duracion_min)) : 'Sin duración'}${t.ob ? ` · <span class="rpf ${e.registrado_rpf ? 'ok' : 'no'}">${e.registrado_rpf ? 'Registrada en el formulario' : 'Falta registrar en el formulario'}</span>` : ''}${e.autor && alumnos.find(x => x.id === e.alumno_id)?.supervisor !== e.autor ? ' · Registró: ' + esc(nomDoc(e.autor)) : ''}</span>
  <span><button class="btn sm" type="button" data-act="editE" data-id="${esc(e.id)}">Editar</button> <button class="btn sm del" type="button" data-act="delE" data-id="${esc(e.id)}">Borrar</button></span></div>`}</div></article>`;
}
function reflHTML(r, editable) {
  return `<article class="refl"><div class="top"><b>${esc(fcorta(r.fecha))}</b><span class="hint">${palabras(r.texto)} palabras</span></div><p>${esc(r.texto)}</p>${editable ? `<div class="acts" style="margin-top:10px"><button class="btn sm" type="button" data-act="editR" data-id="${esc(r.id)}">Editar</button><button class="btn sm del" type="button" data-act="delR" data-id="${esc(r.id)}">Borrar</button></div>` : ''}</article>`;
}

/* ---------- render ---------- */
function render() {
  if ($('#sApp').hidden) return;
  if (typeof pararVoz === 'function') pararVoz();
  const nav = $('#nav');
  nav.hidden = !esDoc();
  const vistas = rol === 'coordinador' ? [['reportes', 'Reportes'], ['panel', 'Administración'], ['reg', 'Registro de alumnos']] : [['reg', 'Mis alumnos']];
  if (esDoc()) nav.innerHTML = vistas.map(([k, t]) => `<button type="button" class="${vista === k ? 'on' : ''}" data-vista="${k}" aria-pressed="${vista === k}">${t}</button>`).join('');
  // "Mi perfil" va arriba a la derecha, con la cuenta (idioma, tema, rol y Salir).
  const bp = $('#bPerfil'); if (bp) { bp.hidden = !esDoc(); bp.classList.toggle('on', vista === 'perfil'); bp.setAttribute('aria-pressed', String(vista === 'perfil')); }
  if (rol === 'coordinador' && vista === 'panel') renderPanel();
  else if (rol === 'coordinador' && vista === 'reportes') renderReportes();
  else if (esDoc() && vista === 'perfil') renderPerfil();
  else if (esDoc()) renderDocente(); else renderAlumno();
}
const tabsHTML = (lista) => `<div class="tabs" role="tablist">${lista.map(([k, t]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-tab="${k}">${esc(t)}</button>`).join('')}</div>`;

function renderDocente() {
  const lista = alumnosVis();
  if (sel && !lista.find(a => a.id === sel)) sel = null;
  if (!sel && lista.length) sel = lista[0].id;
  const ids = new Set(lista.map(a => a.id)), encV = encuentros.filter(e => ids.has(e.alumno_id)), nr = encV.filter(e => TT[e.tipo]?.ob).length;
  $('#meta').textContent = `${lista.length} alumno${lista.length === 1 ? '' : 's'} · ${encV.length} encuentros · ${nr} reflexiones obligatorias · ${email}`;
  const rail = lista.map(a => { const r = new Set(encDe(a.id).filter(e => TT[e.tipo]?.ob).map(e => e.tipo)).size, ea = estadoAlumno(a);
    return `<button type="button" data-id="${esc(a.id)}" class="${a.id === sel ? 'on' : ''}"><span class="est-dot ${ea.c}" aria-hidden="true"></span><span class="sr">Estado ${esc(ea.t)}: </span><span><span class="n">${esc(a.codigo)}</span><span class="s">${esc(a.nombre || a.tema || a.email)}${rol === 'coordinador' && a.supervisor !== email ? ' · ' + esc(nomDoc(a.supervisor)) : ''}</span></span><span class="c">${r}/3</span></button>`; }).join('') || `<p class="note">${alumnos.length ? 'Ningún alumno con este filtro.' : 'Todavía no hay alumnos.'}</p>`;
  const filtroHTML = rol === 'coordinador' ? `<label for="fFiltro" class="hint" style="margin:0 0 4px">Mostrar</label><select id="fFiltro" style="margin-bottom:10px"><option value="todos" ${filtro === 'todos' ? 'selected' : ''}>Todos los alumnos (${alumnos.length})</option><option value="mios" ${filtro === 'mios' ? 'selected' : ''}>Mis alumnos (${alumnos.filter(a => a.supervisor === email).length})</option><option value="sin" ${filtro === 'sin' ? 'selected' : ''}>Sin docente (${alumnos.filter(a => !a.supervisor).length})</option>${docentes.filter(d => d.email !== email).map(d => `<option value="${esc(d.email)}" ${filtro === d.email ? 'selected' : ''}>${esc(d.nombre || d.email)} (${alumnos.filter(a => a.supervisor === d.email).length})</option>`).join('')}</select>` : '';
  const a = alumnos.find(x => x.id === sel);
  let main;
  if (!a && alumnos.length) main = `<div class="card empty"><h2>Sin alumnos en este filtro</h2><p>Elegí otro docente en “Mostrar”.</p></div>`;
  else if (!a && rol !== 'coordinador') main = `<div class="card empty"><h2>Todavía no tenés alumnos asignados</h2><p>La coordinación te asigna los alumnos según tus asignaturas y tu cupo. Revisá que tu cupo esté cargado en “Mi perfil”.</p><button class="btn" type="button" data-vista="perfil">Ir a Mi perfil</button></div>`;
  else if (!a) main = `<div class="card empty"><h2>Empezá por un alumno</h2><p>Registrá a cada estudiante con el correo con el que va a iniciar sesión y asignale un docente. Cuando cree su cuenta con ese correo, va a ver su avance, escribir sus reflexiones y completar su pregunta.</p><button class="btn acc" type="button" data-act="newA">+ Agregar primer alumno</button></div>`;
  else {
    const p = priv[a.id] || {}, es = encDe(a.id), nRef = reflex.filter(r => r.alumno_id === a.id).length, pr = props[a.id];
    main = avisosDocHTML() + tabsHTML([['seg', 'Seguimiento'], ['enc', `Encuentros (${es.length})`], ['refl', `Reflexiones (${nRef})`], ['pi', 'Pregunta' + (pr ? ' ✓' : '')]]);
    if (tab === 'enc') main += bitacoraHTML(a, false);
    else if (tab === 'seg') {
      const sc = escala(a.id), min = es.reduce((s, e) => s + (Number(e.duracion_min) || 0), 0), nx = sc.next;
      main += `<section class="card"><div class="top"><div><h2>${esc(a.codigo)}${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''}</h2><p class="tema">${esc(a.tema || 'Tema sin definir')} · ${esc(a.email)}</p><p class="tema">Docente: ${a.supervisor ? esc(nomDoc(a.supervisor)) : '<span class="alerta">Sin docente</span>'}</p>${fichaAsigHTML(a)}${(() => { const e = estadoAlumno(a); return `<div class="estado-ficha">${badgeEstado(e, true)}${e.n ? `<ul>${[...e.motivos, ...e.otros].map(t => '<li>' + esc(t) + '</li>').join('')}</ul>` : '<p class="hint">Cumple las fechas y sus criterios están al 60 % o más.</p>'}</div>`; })()}</div><span class="chip"><span class="dot ${esc(p.semaforo)}"></span>${esc(SEM[p.semaforo] || 'Sin semáforo')}</span></div>
      <div class="pi"><b>Pregunta de investigación</b>${a.pregunta ? esc(a.pregunta) : '<span style="color:var(--mute)">Todavía sin formular.</span>'}</div>
      ${p.notas ? `<div class="blk"><b>Notas privadas</b><p>${esc(p.notas)}</p></div>` : ''}
      ${sc.html}
      <div class="hours"><span>Supervisión: <b style="color:var(--ink)">${hm(min)}</b> de 3 a 5 h recomendadas</span><span class="meter"><s></s><i style="width:${Math.min(100, min / 300 * 100)}%"></i></span></div>
      ${nx ? `<div class="guia"><b>Próximo: ${esc(TT[nx].t)} · ${esc(TT[nx].d)}${TT[nx].ob ? ' (obligatoria)' : ''} — ${esc(TT[nx].et)}</b><b>Pedile que traiga</b><ul>${TT[nx].pedir.map(x => '<li>' + esc(x) + '</li>').join('')}</ul></div>` : ''}
      ${critHTML(a.id, false)}
      <div class="acts"><button class="btn acc" type="button" data-act="newE">+ Registrar encuentro</button><button class="btn" type="button" data-act="inf">Informe para el alumno</button><button class="btn" type="button" data-act="editA">Editar alumno</button>${rol === 'coordinador' ? '<button class="btn del" type="button" data-act="delA">Borrar alumno</button>' : ''}</div>${historialHTML(a)}</section>
      ${agendaDocHTML(a)}${entregasHTML(a)}${previstaHTML(a, false)}${rpfHTML(a)}
      ${ultimoEncHTML(a, false) || '<div class="card empty" style="margin-top:16px"><p>Sin encuentros registrados.</p></div>'}`;
    } else if (tab === 'refl') {
      const rs = reflex.filter(r => r.alumno_id === a.id);
      main += `<section class="card"><h2 style="font-size:28px">Espacio de reflexión de ${esc(a.codigo)}</h2><p class="hint">Lo escribe el alumno. Vos lo podés leer, no editar. Total: ${rs.reduce((s, r) => s + palabras(r.texto), 0)} palabras en ${rs.length} entradas.</p></section>${rs.map(r => reflHTML(r, false)).join('') || '<div class="card empty" style="margin-top:12px"><p>Todavía no escribió reflexiones.</p></div>'}`;
    } else {
      main += `<section class="card"><h2 style="font-size:28px">Propuesta de pregunta de ${esc(a.codigo)}</h2>${pr ? `<p class="hint">Última actualización: ${esc(new Date(pr.actualizado).toLocaleString(LOC))}</p><pre style="white-space:pre-wrap;background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:14px;font:14px/1.5 Geist,system-ui,sans-serif">${esc(resumenPI(pr.datos || {}))}</pre>` : '<p class="hint">El alumno todavía no completó el formulario “Del área a la pregunta”.</p>'}</section>`;
    }
  }
  $('#app').innerHTML = `<div class="layout"><aside><div class="head"><h2>${rol === 'coordinador' ? 'Alumnos' : 'Mis alumnos'}</h2>${rol === 'coordinador' ? '<button class="btn sm" type="button" data-act="newA">+ Alumno</button>' : ''}</div>${rol !== 'coordinador' ? (() => { const d = docentes.find(x => x.email === email) || {}, n = activosDe(email); return `<p class="hint" style="margin:0 0 10px">${n} asignado${n === 1 ? '' : 's'}${d.cupo ? ' de ' + d.cupo + ' (tu cupo)' : ' · todavía sin cupo cargado'}</p>`; })() : ''}${filtroHTML}<div class="rail" id="rail">${rail}</div></aside><section class="principal" aria-label="Seguimiento del alumno">${main}</section></div>`;
}

/* ---------- agenda ---------- */
function chipEstadoAg(x, paraAlumno) {
  if (x.estado === 'realizado') return '<span class="cta ok">Realizado</span>';
  if (vencidoAg(x)) return paraAlumno ? '<span class="cta no">Ya pasó</span>' : '<span class="cta mal">Pasó la fecha sin registrar</span>';
  const n = diasHasta(x.inicio);
  return n <= 3 ? `<span class="cta pend">${n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : 'En ' + n + ' días'}</span>` : '<span class="cta no">Programado</span>';
}
function filaAgHTML(x, paraAlumno) {
  const d = new Date(x.inicio), tr = traerAg(x);
  return `<li class="ag ${x.estado}${vencidoAg(x) ? ' venc' : ''}"><div class="agf" aria-hidden="true"><b>${d.getDate()}</b><span>${esc((MES[d.getMonth()] || '').slice(0, 3))}</span></div>
  <div class="agc"><p class="agt">${esc(tituloAg(x))} ${x.adicional ? '<span class="chip">Obligatorio adicional</span>' : TT[x.tipo]?.ob ? '<span class="chip">Reflexión obligatoria</span>' : ''} ${chipEstadoAg(x, paraAlumno)}</p>
  <p class="hint">${esc(fDiaLargo(x.inicio))} · ${x.duracion_min} min${x.lugar ? ' · ' + esc(x.lugar) : ''}</p>
  ${x.adicional && x.motivo ? `<p class="hint">Motivo: ${esc(x.motivo)}</p>` : ''}
  ${x.estado === 'programado' && tr.length ? `<details class="traer"><summary class="sumario">${paraAlumno ? 'Qué tenés que llevar' : 'Qué tiene que traer'} (${tr.length})</summary><ul>${tr.map(t => '<li>' + esc(t) + '</li>').join('')}</ul></details>` : ''}
  <div class="acts">${paraAlumno
    ? (x.estado === 'programado' && !vencidoAg(x) ? `<button class="btn sm" type="button" data-act="ics" data-id="${esc(x.id)}">Agregar a mi calendario</button><a class="btn sm" href="${esc(gcalURL(x))}" target="_blank" rel="noopener">Google Calendar</a>` : '')
    : (x.estado === 'programado' ? `<button class="btn sm" type="button" data-act="regAg" data-id="${esc(x.id)}">Registrar encuentro</button><button class="btn sm" type="button" data-act="editAg" data-id="${esc(x.id)}">Cambiar fecha</button><button class="btn sm del" type="button" data-act="canAg" data-id="${esc(x.id)}">Cancelar</button>` : '')}</div></div></li>`;
}
function agendaDocHTML(a) {
  const xs = agDe(a.id), prox = xs.filter(x => x.estado === 'programado'), hechos = xs.filter(x => x.estado === 'realizado');
  return `<section class="card agenda" style="margin-top:16px"><div class="top"><h3 style="margin:0">Agenda de encuentros</h3><button class="btn" type="button" data-act="newAg">+ Agendar encuentro</button></div>
  <p class="hint">${esc(a.codigo)} ve esta agenda y recibe un aviso al ingresar en los 3 días previos. También puede agregarla a su calendario.</p>
  ${prox.length ? `<ol class="aglist">${prox.map(x => filaAgHTML(x, false)).join('')}</ol>` : '<p class="hint">No hay encuentros agendados. Agendá el próximo para que le llegue el aviso.</p>'}
  ${hechos.length ? `<details class="hist"><summary class="sumario">Realizados (${hechos.length})</summary><ol class="aglist">${hechos.map(x => filaAgHTML(x, false)).join('')}</ol></details>` : ''}</section>`;
}
function avisosDocHTML() {
  if (rol === 'coordinador' && filtro !== 'mios') return '';
  const mios = new Set(alumnos.filter(a => a.supervisor === email).map(a => a.id));
  const xs = agenda.filter(x => mios.has(x.alumno_id) && x.estado === 'programado' && ((diasHasta(x.inicio) >= 0 && diasHasta(x.inicio) <= 3) || vencidoAg(x))).sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));
  const pend = [];
  for (const a of alumnos.filter(a => mios.has(a.id))) { for (const p of plazosDe(a)) { if (hechoHito(a, p.hito) || conProrroga(a, p.hito)) continue; const n = diasHasta(p.fecha + 'T12:00:00'); if (n <= U.aviso_dias) { const k = p.promocion + '|' + p.hito; let g = pend.find(x => x.k === k); if (!g) pend.push(g = { k, p, n, quienes: [] }); g.quienes.push(a.codigo); } } }
  pend.sort((x, y) => x.n - y.n);
  if (!xs.length && !pend.length) return '';
  const nom = id => (alumnos.find(a => a.id === id) || {}).codigo || '';
  const plz = pend.length ? `<b style="margin-top:10px">Plazos de la promoción</b><ul>${pend.map(g => `<li>${g.n < 0 ? '<span class="cta mal">Vencido</span> ' : ''}<b>${esc(nomHito(g.p.hito))}</b> · ${esc(nomPromo(g.p.promocion))} · ${g.n < 0 ? 'venció hace ' + (-g.n) + ' día' + (g.n === -1 ? '' : 's') : g.n === 0 ? 'vence hoy' : 'vence en ' + g.n + ' día' + (g.n === 1 ? '' : 's')} · sin hacer: ${esc(g.quienes.join(', '))}</li>`).join('')}</ul>` : '';
  if (!xs.length) return `<div class="recordatorio doc" role="status">${plz}</div>`;
  return `<div class="recordatorio doc" role="status"><b>Tus próximos encuentros</b><ul>${xs.map(x => `<li>${vencidoAg(x) ? '<span class="cta mal">Sin registrar</span> ' : ''}<b>${esc(nom(x.alumno_id))}</b> · ${esc(tituloAg(x))} · ${vencidoAg(x) ? 'fue el ' + esc(fDiaLargo(x.inicio)) : esc(cuandoTxt(x.inicio)) + ' a las ' + esc(fHora(x.inicio))}</li>`).join('')}</ul>${plz}</div>`;
}
function recordatorioAlumnoHTML(a) {
  const x = agDe(a.id).find(y => y.estado === 'programado' && !vencidoAg(y) && diasHasta(y.inicio) <= 3);
  if (!x) return '';
  const tr = traerAg(x);
  return `<div class="recordatorio" role="status"><b>${esc(cap(cuandoTxt(x.inicio)))} a las ${esc(fHora(x.inicio))} tenés ${esc(tituloAg(x))}${x.lugar ? ' · ' + esc(x.lugar) : ''}</b>${tr.length ? `<p>Llevá: ${esc(tr.join('; '))}.</p>` : ''}<div class="acts"><button class="btn sm" type="button" data-act="ics" data-id="${esc(x.id)}">Agregar a mi calendario</button></div></div>`;
}
function plazosAlumnoHTML(a) {
  const ps = plazosDe(a); if (!ps.length) return '';
  return `<section class="card agenda" style="margin-top:16px"><h2 class="h3">Fechas límite de tu promoción · ${esc(nomPromo(a.promocion))}</h2><p class="hint">La fecha máxima para hacer cada encuentro. Tu docente agenda el día exacto. Carga en el sistema del IB: <b>${esc(ESTADOS_IB[cargaDe(a.id)])}</b>.</p>
  <ul class="plazos">${ps.map(p => { const n = diasHasta(p.fecha + 'T12:00:00'), h = hechoHito(a, p.hito), pr = conProrroga(a, p.hito); return `<li><span>${esc(nomHito(p.hito))}${TT[p.hito]?.ob ? ' <span class="chip">Obligatoria</span>' : ''}</span><span class="hint">${esc(fcorta(p.fecha))}</span>${h ? `<span class="cta ok">${esEntrega(p.hito) ? 'Entregado' : 'Hecho'}</span>` : pr ? `<span class="cta mal">Prórroga hasta el ${esc(fcorta(pr.prorroga))}</span>` : n < 0 ? `<span class="cta mal">Venció hace ${-n} día${n === -1 ? '' : 's'}</span>` : n <= U.aviso_dias ? `<span class="cta pend">${n === 0 ? 'Vence hoy' : 'Faltan ' + n + ' día' + (n === 1 ? '' : 's')}</span>` : '<span class="cta no">Pendiente</span>'}</li>`; }).join('')}</ul></section>`;
}
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
function agendaAlumnoHTML(a) {
  const xs = agDe(a.id).filter(x => x.estado === 'programado' && !vencidoAg(x));
  return `<section class="card agenda"><h2 class="h3">Tus próximos encuentros</h2>
  ${xs.length ? `<p class="hint">Los agenda tu docente. Guardalos en tu calendario para recibir la alarma en el celular.</p><ol class="aglist">${xs.map(x => filaAgHTML(x, true)).join('')}</ol>` : '<p class="hint">Tu docente todavía no agendó tu próximo encuentro.</p>'}</section>`;
}
// Calendario: archivo .ics (celular y computadora) y enlace de Google Calendar.
const icsFecha = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsTxt = t => String(t || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
function descAg(x) { const tr = traerAg(x), en = LANG === 'en'; return (en ? 'IB Extended Essay · ' : 'Monografía IB · ') + tituloAg(x) + (x.adicional && x.motivo ? (en ? '\nReason: ' : '\nMotivo: ') + x.motivo : '') + (tr.length ? (en ? '\nBring: ' : '\nLlevá: ') + tr.join('; ') : '') + '\n' + volver(); }
function descargarICS(x) {
  const ini = new Date(x.inicio), fin = finAg(x);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seguimiento de Monografia IB//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:' + x.id + '@monografia', 'DTSTAMP:' + icsFecha(new Date()), 'DTSTART:' + icsFecha(ini), 'DTEND:' + icsFecha(fin),
    'SUMMARY:' + icsTxt((LANG === 'en' ? 'Extended Essay: ' : 'Monografía: ') + tituloAg(x)), 'DESCRIPTION:' + icsTxt(descAg(x)), x.lugar ? 'LOCATION:' + icsTxt(x.lugar) : '',
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTxt((LANG === 'en' ? 'Tomorrow: ' : 'Mañana: ') + tituloAg(x)), 'END:VALARM',
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTxt((LANG === 'en' ? 'In 2 hours: ' : 'En 2 horas: ') + tituloAg(x)), 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' })), l = document.createElement('a');
  l.href = url; l.download = 'Monografia_' + tituloAg(x).replace(/[^\w]+/g, '_') + '.ics'; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Abrí el archivo descargado para agregarlo a tu calendario.');
}
function gcalURL(x) {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: (LANG === 'en' ? 'Extended Essay: ' : 'Monografía: ') + tituloAg(x), dates: icsFecha(new Date(x.inicio)) + '/' + icsFecha(finAg(x)), details: descAg(x) });
  if (x.lugar) p.set('location', x.lugar);
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
function formAgenda(x) {
  const a = alumnos.find(y => y.id === sel); if (!a) return;
  const ocupados = new Set(agenda.filter(y => y.alumno_id === a.id && y.estado !== 'cancelado' && y.tipo && (!x || y.id !== x.id)).map(y => y.tipo));
  const hechos = new Set(encDe(a.id).map(e => e.tipo));
  const libres = ORDEN.filter(k => !ocupados.has(k) && !hechos.has(k));
  x = x || { tipo: libres[0] || null, adicional: !libres.length, duracion_min: 30 };
  const l = x.inicio ? isoLocal(x.inicio) : { f: '', h: '' };
  const valTipo = x.adicional ? '__adic' : x.tipo;
  openPanel(`<h2>${x.id ? 'Cambiar fecha del encuentro' : 'Agendar encuentro'}</h2><p class="hint">${esc(a.codigo)} lo ve en su agenda y recibe un aviso al ingresar en los 3 días previos.</p>
  <label for="agt">Encuentro</label><select id="agt" name="tipo" ${x.id ? 'disabled' : ''}>${ORDEN.filter(k => libres.includes(k) || k === x.tipo).map(k => `<option value="${esc(k)}" ${valTipo === k ? 'selected' : ''}>${esc(TT[k].t)} · ${esc(TT[k].d)}${TT[k].ob ? ' (obligatoria)' : ''}</option>`).join('')}<option value="__adic" ${valTipo === '__adic' ? 'selected' : ''}>Encuentro obligatorio adicional</option></select>
  ${!x.id && libres.length < ORDEN.length ? '<p class="hint">Solo aparecen los encuentros del modelo que todavía no están hechos ni agendados.</p>' : ''}
  <div id="agAdic" ${valTipo === '__adic' ? '' : 'hidden'}>
    <label for="agti">Nombre del encuentro</label><input id="agti" name="titulo" maxlength="80" value="${esc(x.titulo)}" placeholder="Revisión de la metodología" aria-describedby="feAgti"><p class="ferr" id="feAgti"></p>
    <label for="agmo">Motivo (lo ve el alumno)</label><textarea id="agmo" name="motivo" style="min-height:60px" placeholder="Los datos de la prueba piloto no alcanzan para comparar los modelos.">${esc(x.motivo)}</textarea>
    <label for="agtr">Qué tiene que traer (una cosa por renglón)</label><textarea id="agtr" name="traer" style="min-height:70px" placeholder="Tabla con los resultados de la prueba piloto">${esc(x.traer)}</textarea>
  </div>
  <div class="row2"><div><label for="agf">Fecha</label><input id="agf" type="date" name="fecha" required value="${esc(l.f)}" aria-describedby="feAgf"><p class="ferr" id="feAgf"></p></div><div><label for="agh">Hora</label><input id="agh" type="time" name="hora" required value="${esc(l.h)}" step="300"></div></div>
  <div class="row2"><div><label for="agd">Duración</label><select id="agd" name="duracion">${[15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${Number(x.duracion_min) === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></div><div><label for="agl">Lugar o enlace</label><input id="agl" name="lugar" maxlength="200" value="${esc(x.lugar)}" placeholder="Aula 12 o enlace de Meet"></div></div>${acts}`, async fd => {
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    const tipo = x.id ? valTipo : fd.get('tipo'), adic = tipo === '__adic';
    $('#feAgti').textContent = ''; $('#feAgf').textContent = '';
    if (adic && !(fd.get('titulo') || '').trim()) { $('#feAgti').textContent = 'Escribí un nombre para el encuentro.'; $('#agti').focus(); reactivar(); return; }
    const inicio = new Date(fd.get('fecha') + 'T' + fd.get('hora'));
    if (isNaN(inicio)) { $('#feAgf').textContent = 'Elegí una fecha y una hora.'; $('#agf').focus(); reactivar(); return; }
    if (!x.id && inicio < new Date()) { $('#feAgf').textContent = 'Esa fecha ya pasó. Para un encuentro que ya se hizo, usá “Registrar encuentro”.'; $('#agf').focus(); reactivar(); return; }
    const d = { inicio: inicio.toISOString(), duracion_min: Number(fd.get('duracion')) || 30, lugar: (fd.get('lugar') || '').trim() || null };
    if (adic) Object.assign(d, { titulo: fd.get('titulo').trim(), motivo: (fd.get('motivo') || '').trim() || null, traer: (fd.get('traer') || '').trim() || null });
    if (x.id) await q(sb.from('agenda').update(d).eq('id', x.id));
    else await q(sb.from('agenda').insert({ ...d, alumno_id: a.id, adicional: adic, tipo: adic ? null : tipo }));
    closePanel(); toast(x.id ? 'Fecha cambiada. ' + a.codigo + ' ya ve la fecha nueva.' : 'Encuentro agendado. ' + a.codigo + ' ya lo ve en su agenda.'); await recargar();
  });
}

/* ---------- estado automático: de Al día a Crítico ---------- */
// Toma el peor de tres aspectos: fechas de la agenda, encuentros obligatorios y criterios A a E.
const NIVELES = [{ c: 'verde', t: 'Al día' }, { c: 'amarillo', t: 'Aceptable' }, { c: 'naranja', t: 'En riesgo' }, { c: 'rojo', t: 'Crítico' }];
function estadoAlumno(a) {
  const CRIT = critDe(a);
  const mot = [], sube = (k, t) => mot.push({ k, t });
  const ags = agDe(a.id), venc = ags.filter(vencidoAg), hoy = new Date();
  for (const x of venc) {
    const dias = Math.max(1, Math.floor((hoy - finAg(x)) / 864e5)), refl = !x.adicional && TT[x.tipo]?.ob;
    sube(refl || dias > U.naranja_dias ? 3 : 2, `${tituloAg(x)}: pasó hace ${dias} día${dias === 1 ? '' : 's'} sin registrar${refl ? ' (reflexión obligatoria)' : ''}`);
  }
  if (venc.length >= 2) sube(3, `${venc.length} encuentros vencidos sin registrar`);
  const prox = ags.filter(x => x.estado === 'programado' && !vencidoAg(x) && diasHasta(x.inicio) <= U.aviso_dias);
  for (const x of prox) sube(1, `${tituloAg(x)} ${cuandoTxt(x.inicio)}`);
  const hechos = new Set(encDe(a.id).map(e => e.tipo)), hc = histCrit(a.id);
  for (const k of Object.keys(HITO_EXTRA)) { const x = conProrroga(a, k); if (x) { const n = diasHasta(x.prorroga + 'T12:00:00'); sube(3, `Con prórroga: ${nomHito(k).toLowerCase()} ${n < 0 ? 'venció el ' + fcorta(x.prorroga) : 'hasta el ' + fcorta(x.prorroga)}`); } }
  const esA = encDe(a.id);
  if (esA.length && !hechos.has('r3')) { const d = diasDesde(esA[0].fecha); if (d > U.sin_encuentro_dias) sube(1, `${d} días sin encuentros`); }
  const pv0 = prevUlt(a.id);
  if (pv0 && pv0.letra === 'E') sube(3, 'Calificación prevista E: no obtendría el diploma');
  else if (pv0 && pv0.letra === 'D') sube(2, 'Calificación prevista D');
  for (const p of plazosDe(a)) {
    if (hechoHito(a, p.hito) || conProrroga(a, p.hito)) continue;
    const n = diasHasta(p.fecha + 'T12:00:00'), nom = nomHito(p.hito), refl = TT[p.hito]?.ob;
    if (n < 0) { const d = -n; sube(refl || d > U.naranja_dias ? 3 : d > U.amarillo_dias ? 2 : 1, `Plazo de ${nom} vencido hace ${d} día${d === 1 ? '' : 's'}${refl ? ' (reflexión obligatoria)' : ''}`); }
    else if (n <= U.aviso_dias) sube(1, `Plazo de ${nom} ${n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días'}`);
  }
  if (hechos.has('r1') && !hc.length) sube(3, 'Sin estimación de criterios después de la Reflexión 1');
  if (hc.length) {
    const ult = {};
    for (const h of hc) for (const x of CRIT) { const v = pv(h.crit, x.k); if (v !== null) ult[x.k] = v; }
    for (const x of CRIT) {
      if (x.k === 'E' && !hechos.has('r3')) continue; // E se evalúa con la reflexión final
      const v = ult[x.k]; if (v === undefined) continue;
      const pct = v / x.max, txt = `Criterio ${x.k} en ${v} de ${x.max} (${Math.round(pct * 100)} %)`;
      if (pct < U.naranja_pct / 100) sube(3, txt); else if (pct < U.amarillo_pct / 100) sube(2, txt); else if (pct < U.verde_pct / 100) sube(1, txt);
    }
  }
  mot.sort((x, y) => y.k - x.k);
  const n = mot.length ? mot[0].k : 0;
  return { n, ...NIVELES[n], motivos: mot.filter(m => m.k === n).map(m => m.t), otros: mot.filter(m => m.k < n && m.k > 0).map(m => m.t) };
}
// Hitos con fecha límite: los encuentros más dos entregas (modelo de supervisión del IB):
// el borrador completo va antes de la Consulta 3 y la entrega final antes de la entrevista final (Reflexión 3).
const HITO_EXTRA = {
  borrador: { t: 'Entrega del borrador completo', d: 'versión completa para que el docente la comente una sola vez' },
  final: { t: 'Entrega final (interna)', d: 'versión final al docente, antes de la entrevista final' }
};
function HITOS() {
  const r = [];
  for (const k of ORDEN) { if (k === 'c3') r.push('borrador'); if (k === 'r3') r.push('final'); r.push(k); }
  for (const k of ['borrador', 'final']) if (!r.includes(k)) r.push(k);
  return r;
}
const esEntrega = k => Object.prototype.hasOwnProperty.call(HITO_EXTRA, k);
const nomHito = k => esEntrega(k) ? HITO_EXTRA[k].t : (TT[k] || TT.otra).t;
const descHito = k => esEntrega(k) ? HITO_EXTRA[k].d : (TT[k] || TT.otra).d;
const entDe = (id, k) => entregas.find(x => x.alumno_id === id && x.tipo === k);
const hechoHito = (a, k) => esEntrega(k) ? !!(entDe(a.id, k) || {}).entregado : encDe(a.id).some(e => e.tipo === k);
const conProrroga = (a, k) => { const x = entDe(a.id, k); return x && !x.entregado && x.prorroga ? x : null; };
const plazosDe = a => a && a.promocion ? plazos.filter(p => p.promocion === a.promocion).sort((x, y) => HITOS().indexOf(x.hito) - HITOS().indexOf(y.hito)) : [];
const prevDe = id => previstas.filter(x => x.alumno_id === id).sort((x, y) => String(x.creado).localeCompare(String(y.creado)));
const prevUlt = id => prevDe(id).at(-1) || null;
const badgeEstado = (e, corto) => `<span class="est ${e.c}"><span class="pt" aria-hidden="true"></span>${esc(e.t)}${!corto && e.motivos.length ? ': ' + esc(e.motivos[0]) : ''}</span>`;

/* ---------- entregas (borrador completo y entrega final) y prórrogas ---------- */
function entregasHTML(a) {
  const fila = k => {
    const p = plazosDe(a).find(x => x.hito === k), en = entDe(a.id, k) || {}, pr = conProrroga(a, k);
    const estado = en.entregado ? `<span class="cta ok">Entregado el ${esc(fcorta(en.entregado))}</span>` : pr ? `<span class="cta mal">Prórroga hasta el ${esc(fcorta(pr.prorroga))}</span>` : p ? (diasHasta(p.fecha + 'T12:00:00') < 0 ? '<span class="cta mal">Vencido</span>' : '<span class="cta no">Pendiente</span>') : '<span class="cta no">Sin fecha límite</span>';
    const bot = en.entregado ? `<button class="btn sm" type="button" data-act="entAnu" data-id="${esc(a.id)}" data-k="${k}">Anular entrega</button>`
      : `<button class="btn sm pri" type="button" data-act="entReg" data-id="${esc(a.id)}" data-k="${k}">Registrar entrega</button> <button class="btn sm" type="button" data-act="entPro" data-id="${esc(a.id)}" data-k="${k}">${pr ? 'Cambiar prórroga' : 'Dar prórroga'}</button>${pr ? ` <button class="btn sm" type="button" data-act="entProQ" data-id="${esc(a.id)}" data-k="${k}">Quitar prórroga</button>` : ''}`;
    return `<li><div class="ent-t"><b>${esc(nomHito(k))}</b><span class="hint">${p ? 'Fecha límite: ' + esc(fcorta(p.fecha)) : 'La promoción no tiene fecha límite para esta entrega'}${pr && pr.motivo ? ' · Motivo de la prórroga: ' + esc(pr.motivo) : ''}</span></div>${estado}<div class="ent-b">${bot}</div></li>`;
  };
  const ib = cargaDe(a.id), filaIB = `<li><div class="ent-t"><label for="cib_${esc(a.id)}" style="margin:0"><b>Carga en el sistema del IB</b></label><span class="hint">El estado de la monografía en el sistema de carga de trabajos del IB.</span></div><select id="cib_${esc(a.id)}" class="cargaIB" data-id="${esc(a.id)}" style="max-width:220px">${Object.entries(ESTADOS_IB).map(([k, t]) => `<option value="${k}" ${ib === k ? 'selected' : ''}>${t}</option>`).join('')}</select></li>`;
  return `<section class="card" style="margin-top:16px"><h3 style="margin:0 0 4px">Entregas</h3><p class="hint">El borrador completo lo comentás una sola vez. La versión final la leés antes de la entrevista final. Una prórroga deja al alumno en Crítico hasta que entrega.</p><ul class="entregas">${Object.keys(HITO_EXTRA).map(fila).join('')}${filaIB}</ul></section>`;
}
function formEntrega(a, k) {
  openPanel(`<h2>Registrar entrega</h2><p class="hint">${esc(a.codigo)} · ${esc(nomHito(k))}</p>
  <label for="enF">Fecha en que entregó</label><input id="enF" name="f" type="date" required value="${esc(today())}" max="${esc(today())}">${acts}`, async fd => {
    await q(sb.from('entregas').upsert({ alumno_id: a.id, tipo: k, entregado: fd.get('f') }));
    closePanel(); toast('Entrega registrada'); await recargar();
  });
}
function formProrroga(a, k) {
  const pr = conProrroga(a, k), p = plazosDe(a).find(x => x.hito === k);
  openPanel(`<h2>${pr ? 'Cambiar prórroga' : 'Dar prórroga'}</h2><p class="hint">${esc(a.codigo)} · ${esc(nomHito(k))}${p ? ' · fecha límite de la promoción: ' + esc(fcorta(p.fecha)) : ''}</p>
  <p class="aviso">Mientras tenga la prórroga, el alumno aparece en <b>Crítico</b>. Vuelve a su color cuando registres la entrega.</p>
  <label for="prF">Nueva fecha de entrega</label><input id="prF" name="f" type="date" required min="${esc(today())}" value="${esc(pr ? pr.prorroga : '')}">
  <label for="prM">Motivo</label><textarea id="prM" name="m" required placeholder="Ej.: estuvo enfermo dos semanas; lo acordamos con la coordinación.">${esc(pr && pr.motivo || '')}</textarea>
  <p class="hint">Queda en el historial del alumno.</p>${acts}`, async fd => {
    await q(sb.from('entregas').upsert({ alumno_id: a.id, tipo: k, prorroga: fd.get('f'), motivo: (fd.get('m') || '').trim() }));
    closePanel(); toast('Prórroga guardada: el alumno queda en Crítico hasta que entregue'); await recargar();
  });
}

/* ---------- calificación prevista (A–E) ---------- */
// Resumen propio de los descriptores de calificaciones finales (Guía 2027). Ver la guía para el texto oficial.
const LETRAS = {
  A: 'Investigación eficaz y pregunta bien delimitada; conocimiento excelente del tema; análisis hábil y argumentación sostenida con pruebas; la investigación se evalúa críticamente. Reflexión evaluativa, con crecimiento y transferencia explícitos.',
  B: 'Investigación adecuada y pregunta explorable; buen conocimiento del tema; conclusiones coherentes y argumentación razonada, a menudo con pruebas; a veces hay evaluación crítica. Reflexión clara, con indicios de crecimiento.',
  C: 'Hay investigación, pero la pregunta no siempre es explorable; conocimiento en general pertinente; análisis parcialmente pertinente y discusión más descriptiva que analítica; intento de evaluación. Reflexión con algunas señales de crecimiento.',
  D: 'Falta investigación a fondo y la pregunta es difícil de responder; conocimiento a veces poco pertinente; análisis poco pertinente y conclusiones incoherentes; sin evaluación. Reflexión limitada.',
  E: 'Poca claridad sobre qué es una monografía; enfoque no sistemático; conocimiento limitado; análisis incoherente. Reflexión sin pruebas. Con E no se obtiene el diploma.'
};
const letrasDe = a => ({ ...(LANG === 'en' ? LETRAS_EN : LETRAS), ...((a && LETRASP[a.promocion]) || {}) });
function previstaHTML(a, paraAlumno) {
  const LETRAS = letrasDe(a);
  const hs = prevDe(a.id), u = hs.at(-1);
  if (paraAlumno && !u) return '';
  const cab = u ? `<div class="cprev"><span class="letra l${u.letra}" aria-hidden="true">${u.letra}</span><div><b>Calificación prevista: ${u.letra}</b><span class="hint">${esc(fcorta(String(u.creado).slice(0, 10)))}${u.autor ? ' · ' + esc(nomDoc(u.autor)) : ''}</span><p>${esc(LETRAS[u.letra])}</p>${u.comentario ? `<p><b>Comentario:</b> ${esc(u.comentario)}</p>` : ''}</div></div>` : '<p class="hint">Todavía no cargaste la calificación prevista.</p>';
  const hist = hs.length > 1 ? `<details class="hist"><summary>Cambios anteriores (${hs.length - 1})</summary><ul>${hs.slice(0, -1).reverse().map(x => `<li><b>${x.letra}</b> · ${esc(fcorta(String(x.creado).slice(0, 10)))}${x.comentario ? ' · ' + esc(x.comentario) : ''}</li>`).join('')}</ul></details>` : '';
  return `<section class="card" style="margin-top:16px"><div class="top"><h3 style="margin:0">${paraAlumno ? 'Tu calificación prevista' : 'Calificación prevista (A–E)'}</h3>${paraAlumno ? '' : `<button class="btn sm" type="button" data-act="prevCargar" data-id="${esc(a.id)}">${u ? 'Actualizar' : 'Cargar'}</button>`}</div>
  ${cab}${hist}<p class="hint">${paraAlumno ? 'Es lo que tu docente estima hoy según los descriptores del IB. No es tu nota: la monografía la evalúa un examinador del IB.' : 'Se basa en los descriptores de calificaciones finales del IB, no en la suma de puntos: los límites entre letras cambian en cada convocatoria. El alumno la ve.'}</p></section>`;
}
function formPrevista(a) {
  const LETRAS = letrasDe(a);
  const u = prevUlt(a.id);
  openPanel(`<h2>Calificación prevista</h2><p class="hint">${esc(a.codigo)}. Elegí la letra cuyo descriptor describe mejor el trabajo de hoy. El alumno la va a ver.</p>
  <fieldset class="bloque"><legend>Letra</legend>${Object.entries(LETRAS).map(([l, d]) => `<label class="opt-letra"><input type="radio" name="l" value="${l}" required ${u && u.letra === l ? 'checked' : ''}><span class="letra l${l}" aria-hidden="true">${l}</span><span><b>${l}</b> ${esc(d)}</span></label>`).join('')}</fieldset>
  <label for="pvC">Comentario para el alumno (opcional)</label><textarea id="pvC" name="c" placeholder="Qué le falta para subir de letra."></textarea>
  <p class="hint">Resumen de los descriptores de la Guía de la Monografía (primera evaluación 2027).</p>${acts}`, async fd => {
    await q(sb.from('calificaciones_previstas').insert({ alumno_id: a.id, letra: fd.get('l'), comentario: (fd.get('c') || '').trim() || null }));
    closePanel(); toast('Calificación prevista guardada: ' + fd.get('l')); await recargar();
  });
}

/* ---------- criterios de la convocatoria ---------- */
/* ---------- criterios por promoción ---------- */
const conEstim = codigo => encuentros.some(e => e.crit && Object.keys(e.crit).length && (alumnos.find(a => a.id === e.alumno_id) || {}).promocion === codigo);
const critPromo = codigo => (CRITP[codigo] && CRITP[codigo].length) ? CRITP[codigo] : null;
function criteriosAdminHTML() {
  const filas = promos.map(p => {
    const C = critPromo(p.codigo), fijo = p.finalizada, bloq = !fijo && conEstim(p.codigo);
    const est = fijo ? '<span class="cta no">Fijos: promoción finalizada</span>' : bloq ? '<span class="cta no">Fijos: ya hay correcciones</span>' : '<span class="cta ok">Editables</span>';
    return `<article class="critrep"><header><div><h4>${esc(p.nombre)}</h4><p class="hint">${C ? C.map(x => x.k + ' ' + x.max).join(' · ') + ' · Total ' + totMax(C) + ' puntos' : 'Sin criterios propios: usa los de la base (Guía 2027)'}</p></div>${est}</header>
    <div class="acts"><button class="btn sm ${fijo || bloq ? '' : 'pri'}" type="button" data-act="critEdit" data-id="${esc(p.codigo)}">${fijo || bloq ? 'Ver' : 'Editar'}</button>${fijo || bloq ? '' : ` <button class="btn sm" type="button" data-act="critCopy" data-id="${esc(p.codigo)}">Copiar de otra promoción</button>`}</div></article>`;
  }).join('');
  return `<section class="card" style="margin-top:16px"><h3 style="margin:0 0 4px">Criterios por promoción</h3>
  <p class="hint">Cada promoción se evalúa con los criterios de la guía de su examen. Son los mismos para todas las asignaturas. Para un año nuevo, copiá los del anterior y modificalos.</p>
  <ul class="hint reglas-crit"><li><b>Promoción finalizada:</b> sus criterios quedan fijos. Si la reabrís, se pueden volver a editar.</li><li><b>Con correcciones cargadas</b> (un docente ya estimó criterios de algún alumno de la promoción): los criterios quedan fijos y no se pueden modificar.</li></ul>
  ${promos.length ? `<div class="repgrid">${filas}</div>` : '<p class="hint">Todavía no hay promociones.</p>'}</section>`;
}
function formCopiarCrit(p) {
  if (!p) return;
  const otras = promos.filter(x => x.codigo !== p.codigo && critPromo(x.codigo));
  openPanel(`<h2>Copiar criterios a ${esc(p.nombre)}</h2><p class="hint">Se copian los criterios, las bandas, los descriptores y los descriptores de la calificación prevista. Después los podés modificar. La promoción de origen no cambia.</p>
  <label for="ccO">Copiar de</label><select id="ccO" name="o">${otras.map(x => `<option value="${esc(x.codigo)}">${esc(x.nombre)}</option>`).join('')}<option value="">Base: Guía 2027 (resumida)</option></select>
  <p class="aviso">Reemplaza los criterios que tiene ahora ${esc(p.nombre)}.</p>${acts}`, async fd => {
    const o = fd.get('o') || null;
    await q(sb.rpc('copiar_criterios', { p_origen: o, p_destino: p.codigo }));
    closePanel(); toast('Criterios copiados a ' + p.nombre + (o ? ' desde ' + nomPromo(o) : ' desde la base')); await recargar();
  });
}
let MC = null;
function formCritPromo(p) {
  if (!p) return;
  const fin = !!p.finalizada, bloq = !fin && conEstim(p.codigo), fijo = fin || bloq;
  const L = { ...LETRAS, ...(LETRASP_ES[p.codigo] || {}) }, LE = { ...LETRAS_EN, ...Object.fromEntries(Object.entries(LETRASP_EN[p.codigo] || {}).filter(([, v]) => v)) };
  const base = critPromo(p.codigo);
  MC = { p, fijo, bloq, L, LE, crit: base ? base.map(x => ({ k: x.k, n: x.es.n, nEn: x.en.n, max: x.max, q: x.es.q, qEn: x.en.q, b: x.b.map(b => ({ d: b[0], h: b[1], t: b[3], tEn: b[4] })) }))
    : CRIT.map(x => ({ k: x.k, n: x.n, nEn: (CRIT_EN[x.k] || {}).n || '', max: x.max, q: x.q || '', qEn: (CRIT_EN[x.k] || {}).q || '', b: x.b.map(b => ({ d: b[0], h: b[1], t: b[2], tEn: '' })) })) };
  openPanel(`<h2>Criterios · ${esc(p.nombre)}</h2>
  ${fin ? '<p class="aviso">La promoción está finalizada: los criterios quedan fijos. Para cambiarlos, reabrila en Promociones.</p>' : bloq ? '<p class="aviso">Esta promoción ya tiene correcciones cargadas con estos criterios: quedan fijos y no se pueden modificar. Para otro año, creá la promoción y copialos desde acá.</p>' : '<p class="hint">Cada criterio tiene un código de una letra, su puntaje máximo y bandas que van de 1 al máximo, sin huecos (por ejemplo 1–2, 3–4, 5–6). El 0 es “no alcanza ningún nivel”.</p>'}
  <div id="crEd"></div><p class="ferr" id="feCr" role="alert"></p>
  ${fijo ? '<div class="pact"><button class="btn pri" type="button" data-act="close">Cerrar</button></div>' : acts}`, fijo ? null : async () => {
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    leerMC(); const err = validarMC(); if (err) { $('#feCr').textContent = err; reactivar(); return; }
    const crit = MC.crit.map(x => ({ codigo: x.k, nombre: x.n, nombre_en: x.nEn || '', puntaje_max: x.max, pregunta: x.q, pregunta_en: x.qEn || '', bandas: x.b.map(b => ({ desde: b.d, hasta: b.h, descriptor: b.t, descriptor_en: b.tEn || '' })) }));
    const letras = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(l => [l, { es: MC.L[l], en: MC.LE[l] || '' }]));
    await q(sb.rpc('guardar_criterios', { p_promo: p.codigo, p_crit: crit, p_letras: letras }));
    closePanel(); toast('Criterios de ' + p.nombre + ' guardados'); await recargar();
  });
  pintarMC();
  $('#crEd').addEventListener('click', ev => {
    const b = ev.target.closest('[data-cr]'); if (!b) return; leerMC();
    const [op, i, j] = [b.dataset.cr, Number(b.dataset.i), Number(b.dataset.j)];
    if (op === 'addC') { const usadas = new Set(MC.crit.map(x => x.k)), k = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !usadas.has(l)); MC.crit.push({ k: k || '', n: '', nEn: '', max: 4, q: '', qEn: '', b: [{ d: 1, h: 2, t: '', tEn: '' }, { d: 3, h: 4, t: '', tEn: '' }] }); }
    else if (op === 'delC') MC.crit.splice(i, 1);
    else if (op === 'addB') { const c = MC.crit[i], u = c.b.at(-1); c.b.push({ d: u ? u.h + 1 : 1, h: u ? Math.min(c.max, u.h + 2) : c.max, t: '', tEn: '' }); }
    else if (op === 'delB') MC.crit[i].b.splice(j, 1);
    pintarMC();
    const f = op === 'addC' ? $('#crN_' + (MC.crit.length - 1)) : op === 'addB' ? $(`#crT_${i}_${MC.crit[i].b.length - 1}`) : null; if (f) f.focus();
  });
}
function pintarMC() {
  const ro = MC.fijo, est = MC.fijo || MC.bloq, dis = v => v ? 'readonly' : '';
  $('#crEd').innerHTML = MC.crit.map((x, i) => `<fieldset class="bloque crit-ed"><legend>Criterio ${esc(x.k || '?')}${x.n ? ' · ' + esc(x.n) : ''}</legend>
    <div class="row3"><div><label for="crK_${i}">Código (una letra)</label><input id="crK_${i}" maxlength="1" value="${esc(x.k)}" ${dis(est)} style="max-width:90px;text-transform:uppercase"></div>
    <div style="grid-column:span 2"><label for="crN_${i}">Nombre</label><input id="crN_${i}" value="${esc(x.n)}" ${dis(ro)}></div></div>
    <label for="crNe_${i}">Nombre · versión en inglés (opcional)</label><input id="crNe_${i}" lang="en" value="${esc(x.nEn || '')}" ${dis(ro)}>
    <label for="crM_${i}">Puntaje máximo</label><input id="crM_${i}" type="number" min="1" max="50" value="${x.max}" ${dis(est)} style="max-width:120px">
    <label for="crQ_${i}">Pregunta de orientación</label><textarea id="crQ_${i}" ${dis(ro)} style="min-height:60px">${esc(x.q)}</textarea>
    <label for="crQe_${i}">Pregunta de orientación · versión en inglés (opcional)</label><textarea id="crQe_${i}" lang="en" ${dis(ro)} style="min-height:60px">${esc(x.qEn || '')}</textarea>
    <p class="lbl-b">Bandas</p>
    ${x.b.map((b, j) => `<div class="banda-ed"><div class="row2"><div><label for="crD_${i}_${j}">Desde</label><input id="crD_${i}_${j}" type="number" min="1" max="50" value="${b.d}" ${dis(est)}></div><div><label for="crH_${i}_${j}">Hasta</label><input id="crH_${i}_${j}" type="number" min="1" max="50" value="${b.h}" ${dis(est)}></div></div>
      <label for="crT_${i}_${j}">Descriptor de ${b.d === b.h ? b.d : b.d + '–' + b.h} puntos</label><textarea id="crT_${i}_${j}" ${dis(ro)} style="min-height:60px">${esc(b.t)}</textarea>
      <label for="crTe_${i}_${j}">Descriptor · versión en inglés (opcional)</label><textarea id="crTe_${i}_${j}" lang="en" ${dis(ro)} style="min-height:60px">${esc(b.tEn || '')}</textarea>
      ${est ? '' : `<button class="btn sm del" type="button" data-cr="delB" data-i="${i}" data-j="${j}">Quitar esta banda</button>`}</div>`).join('')}
    ${est ? '' : `<div class="acts"><button class="btn sm" type="button" data-cr="addB" data-i="${i}">+ Banda</button><button class="btn sm del" type="button" data-cr="delC" data-i="${i}">Quitar criterio ${esc(x.k)}</button></div>`}</fieldset>`).join('')
  + (est ? '' : `<button class="btn" type="button" data-cr="addC">+ Criterio</button>`)
  + `<fieldset class="bloque"><legend>Descriptores de la calificación prevista (A–E)</legend>${['A', 'B', 'C', 'D', 'E'].map(l => `<label for="crL_${l}">Calificación ${l}</label><textarea id="crL_${l}" ${dis(ro)} style="min-height:60px">${esc(MC.L[l] || '')}</textarea><label for="crLe_${l}">Calificación ${l} · versión en inglés (opcional)</label><textarea id="crLe_${l}" lang="en" ${dis(ro)} style="min-height:60px">${esc(MC.LE[l] || '')}</textarea>`).join('')}</fieldset>
  <p class="hint">Total: ${totMax(MC.crit.map(x => ({ max: Number(x.max) || 0 })))} puntos.</p>`;
}
function leerMC() {
  if (!MC || MC.fijo) return; const v = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  MC.crit.forEach((x, i) => { x.k = v('crK_' + i).trim().toUpperCase(); x.n = v('crN_' + i).trim(); x.nEn = v('crNe_' + i).trim(); x.max = Number(v('crM_' + i)); x.q = v('crQ_' + i).trim(); x.qEn = v('crQe_' + i).trim();
    x.b.forEach((b, j) => { b.d = Number(v(`crD_${i}_${j}`)); b.h = Number(v(`crH_${i}_${j}`)); b.t = v(`crT_${i}_${j}`).trim(); b.tEn = v(`crTe_${i}_${j}`).trim(); }); });
  for (const l of ['A', 'B', 'C', 'D', 'E']) { MC.L[l] = v('crL_' + l).trim(); MC.LE[l] = v('crLe_' + l).trim(); }
}
function validarMC() {
  if (!MC.crit.length) return 'Tiene que haber al menos un criterio.';
  const vistos = new Set();
  for (const x of MC.crit) {
    if (!/^[A-Z]$/.test(x.k)) return 'Cada criterio necesita un código de una letra (A a Z).';
    if (vistos.has(x.k)) return `El código ${x.k} está repetido.`; vistos.add(x.k);
    if (!x.n) return `Falta el nombre del criterio ${x.k}.`;
    if (!Number.isInteger(x.max) || x.max < 1 || x.max > 50) return `El puntaje máximo de ${x.k} tiene que ser un entero entre 1 y 50.`;
    if (!x.b.length) return `El criterio ${x.k} necesita al menos una banda.`;
    let prev = 0;
    for (const b of x.b) {
      if (!Number.isInteger(b.d) || !Number.isInteger(b.h) || b.d > b.h) return `En ${x.k}, cada banda va de un número a otro igual o mayor.`;
      if (b.d !== prev + 1) return `En ${x.k}, las bandas tienen que seguirse sin huecos ni superposiciones desde 1 (después de ${prev} viene ${prev + 1}).`;
      if (!b.t) return `En ${x.k}, falta el descriptor de la banda ${b.d}–${b.h}.`;
      prev = b.h;
    }
    if (prev !== x.max) return `En ${x.k}, la última banda tiene que terminar en ${x.max}, el puntaje máximo.`;
  }
  for (const l of ['A', 'B', 'C', 'D', 'E']) if (!MC.L[l]) return `Falta el descriptor de la calificación ${l}.`;
  return '';
}

/* ---------- datos en inglés (asignaturas, encuentros, criterios de la base) ---------- */
const ASIG_EN = { LIT: 'Language A: literature', LYL: 'Language A: language and literature', LB: 'Language B', LC: 'Classical languages', ASC: 'Social and cultural anthropology', ECO: 'Economics', FIL: 'Philosophy', GEO: 'Geography', GEM: 'Business management', HIS: 'History', POL: 'Global politics', PSI: 'Psychology', REL: 'World religions', SDI: 'Digital society', BIO: 'Biology', QUI: 'Chemistry', INF: 'Computer science', TD: 'Design technology', FIS: 'Physics', CDES: 'Sports, exercise and health science', MAT: 'Mathematics', AV: 'Visual arts', CIN: 'Film', DAN: 'Dance', MUS: 'Music', TEA: 'Theatre', SAS: 'Environmental systems and societies', LRT: 'Literature and performance' };
const GRUPO_EN = { 'Estudios de Lengua y Literatura': 'Studies in language and literature', 'Adquisición de Lenguas': 'Language acquisition', 'Individuos y Sociedades': 'Individuals and societies', 'Ciencias': 'Sciences', 'Matemáticas': 'Mathematics', 'Artes': 'The arts', 'Transdisciplinarias': 'Interdisciplinary subjects' };
const TIPOS_EN = {
  c1: { t: 'Check-in 1', d: 'Initial ideas', et: 'Stage 1 · Topic and question', pedir: ['2 or 3 topic ideas', 'First readings or sources consulted', 'Start of the reflection space'], preg: ['What sparked your interest in this topic?', 'What have you read so far? What surprised you?', 'Is it a computer science problem or one from another discipline?', 'Is this research or building a product?', 'How will you organise your reflection space?'] },
  c2: { t: 'Check-in 2', d: 'Resources and RQ', et: 'Stage 1 · Topic and question', pedir: ['Provisional research question', '3 to 5 academic sources', 'Variables and metrics to use'], preg: ['What will you change and what will you measure?', 'What exactly does “better” mean in your question?', 'Are there enough sources to answer it?', 'Do you have the equipment, the data and the time to do it?', 'Do you need to rephrase the question so it allows analysis?'] },
  r1: { t: 'Reflection 1', d: 'First session', et: 'Stage 1 · Topic and question', pedir: ['Proposal: question, variables, metrics and method', 'Research and writing timeline', 'Extracts from the reflection space'], preg: ['Why does this topic interest you and why is it important?', 'What theory or concepts underpin your research?', 'Which methods will you use and why are they suitable?', 'Are there ethical or data-licensing issues to consider?', 'What are your next steps and when do you start writing?'] },
  r2: { t: 'Reflection 2', d: 'Interim session', et: 'Stage 2 · Research and writing', pedir: ['Data obtained or preliminary results', 'A written extract (introduction or methodology)', 'Updated bibliography', 'Record of obstacles and decisions'], preg: ['What obstacles did you meet and how did you solve them?', 'Has your question or your understanding of the topic changed?', 'Are your methods working? What would you adjust?', 'What argument will you sustain in the essay?', 'How did you evaluate the reliability of your sources and your data?'] },
  c3: { t: 'Check-in 3', d: 'Complete draft', et: 'Stage 2 · Research and writing', pedir: ['Complete draft, with time to read it', 'Word count', 'Complete bibliography'], preg: ['Is your question the same on the title page, in the introduction and in the conclusion?', 'I am not sure I follow your argument here: what did you mean?', 'Are you sure your data and calculations are accurate?', 'Are you sure this belongs in an appendix?', 'Does your conclusion include all your relevant findings?'] },
  r3: { t: 'Reflection 3', d: 'Final interview', et: 'Stage 3 · Final version', pedir: ['Clean final version in PDF', 'Extracts from the reflection space that show how the process evolved', 'Ideas for the 500-word reflection'], preg: ['Which decision would you change if you started again?', 'At what point did your view of the problem change?', 'Which new skill will you use in another subject or at university?', 'How do you know your conclusions are reliable?', 'Can you confirm that all the work is your own?'] },
  otra: { t: 'Other check-in', d: 'Support meeting', et: '', pedir: [], preg: [] }
};
const CRIT_EN = {
  A: { n: 'Framework for the essay', q: 'Do the research question, the methods and the structure form an effective framework?' },
  B: { n: 'Knowledge and understanding', q: 'Are knowledge and understanding of the topic demonstrated?' },
  C: { n: 'Analysis and line of argument', q: 'Is the information analysed and is a coherent line of argument developed?' },
  D: { n: 'Discussion and evaluation', q: 'Are the findings discussed and is the essay evaluated?' },
  E: { n: 'Reflection', q: 'Is the effect of the experience on the student’s learning evaluated? (only the 500-word reflection)' }
};
const LETRAS_EN = {
  A: 'Effective research and a well-focused question; excellent knowledge of the topic; skilful analysis and an argument sustained by evidence; the research is critically evaluated. Evaluative reflection, with explicit growth and transfer.',
  B: 'Adequate research and an explorable question; good knowledge of the topic; coherent conclusions and a reasoned argument, often with evidence; some critical evaluation. Clear reflection, with signs of growth.',
  C: 'Some research, but the question is not always explorable; generally relevant knowledge; partly relevant analysis and discussion more descriptive than analytical; an attempt at evaluation. Reflection with some signs of growth.',
  D: 'Lacks thorough research and the question is hard to answer; knowledge sometimes of little relevance; analysis of little relevance and incoherent conclusions; no evaluation. Limited reflection.',
  E: 'Little clarity about what an extended essay is; unsystematic approach; limited knowledge; incoherent analysis. Reflection without evidence. A grade E means the diploma is not awarded.'
};

/* ---------- voz: dictado (docentes y coordinación) y escuchar (todos) ----------
   Dictado: Web Speech API del navegador (Chrome, Edge, Safari). En Chrome/Edge la voz se procesa en
   los servidores del navegador; por eso solo lo usan docentes y coordinación.
   Escuchar: speechSynthesis, en el mismo dispositivo. */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const TTS = 'speechSynthesis' in window ? window.speechSynthesis : null;
const CAMPOS_VOZ = 'textarea:not(#cvT), input#abM, input#agti, input#ft';
const LEIBLES = '.guia, .aviso, .recordatorio, .cprev, .leible';
let dictando = null, leyendo = null;
const puedeDictar = () => !!SR && (rol === 'docente' || rol === 'coordinador');
function idiomaVoz() {
  const a = esDoc() ? alumnos.find(x => x.id === sel) : alumnoActual();
  return ({ en: 'en-US', fr: 'fr-FR' })[a && a.idioma] || 'es-AR';
}
function pararVoz() {
  if (dictando) { try { dictando.rec.stop(); } catch (e) {} }
  if (TTS && TTS.speaking) TTS.cancel();
  leyendo = null;
}
function hablar(texto, boton, lang) {
  if (!TTS) { toast('Este navegador no puede leer en voz alta.'); return; }
  if (leyendo === boton) { TTS.cancel(); return; }
  TTS.cancel();
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!t) { toast('No hay texto para escuchar.'); return; }
  const u = new SpeechSynthesisUtterance(t), L = lang || 'es-AR';
  u.lang = L; const v = TTS.getVoices().find(x => x.lang === L) || TTS.getVoices().find(x => x.lang && x.lang.startsWith(L.slice(0, 2))); if (v) u.voice = v;
  u.rate = 0.95;
  const que = boton.dataset.que ? '<span class="sr"> ' + esc(boton.dataset.que) + '</span>' : '';
  const marcar = on => { boton.setAttribute('aria-pressed', on ? 'true' : 'false'); boton.innerHTML = (on ? '<span aria-hidden="true">⏹</span> Detener' : '<span aria-hidden="true">🔊</span> Escuchar') + que; };
  u.onstart = () => { leyendo = boton; marcar(true); };
  u.onend = u.onerror = () => { if (leyendo === boton) leyendo = null; if (boton.isConnected) marcar(false); };
  TTS.speak(u);
}
function dictar(campo, boton, estado) {
  if (dictando && dictando.campo === campo) { dictando.rec.stop(); return; }
  if (dictando) dictando.rec.stop();
  const rec = new SR(); rec.lang = idiomaVoz(); rec.continuous = true; rec.interimResults = true;
  const base = campo.value;
  let final = '';
  const que = boton.dataset.que ? '<span class="sr"> ' + esc(boton.dataset.que) + '</span>' : '';
  const marcar = on => { boton.setAttribute('aria-pressed', on ? 'true' : 'false'); boton.innerHTML = (on ? '<span aria-hidden="true">⏹</span> Terminar dictado' : '<span aria-hidden="true">🎤</span> Dictar') + que; campo.classList.toggle('dictando', on); };
  const poner = extra => { const sep = base && !/\s$/.test(base) ? ' ' : ''; campo.value = base + sep + (final + extra).trim(); campo.dispatchEvent(new Event('input', { bubbles: true })); };
  rec.onresult = ev => {
    let prov = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) final += r[0].transcript.trim() + ' '; else prov += r[0].transcript; }
    poner(prov); estado.textContent = prov ? 'Escuchando…' : '';
  };
  rec.onerror = ev => {
    const m = ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'El navegador no tiene permiso para usar el micrófono. Permitilo en el candado de la barra de direcciones y volvé a intentar.'
      : ev.error === 'no-speech' ? 'No se escuchó nada. Probá de nuevo, más cerca del micrófono.' : ev.error === 'network' ? 'El dictado necesita conexión a internet.' : ev.error === 'aborted' ? '' : 'No se pudo dictar (' + ev.error + ').';
    if (m) toast(m);
  };
  rec.onend = () => { poner(''); marcar(false); estado.textContent = ''; if (dictando && dictando.rec === rec) dictando = null; };
  try { rec.start(); dictando = { rec, campo }; marcar(true); estado.textContent = 'Escuchando… hablá y tocá “Terminar dictado” al final.'; campo.focus(); }
  catch (e) { toast('No se pudo empezar a dictar.'); }
}
function mejorarCampos(root) {
  root.querySelectorAll(CAMPOS_VOZ).forEach(c => {
    if (c.dataset.voz || c.type === 'hidden') return; c.dataset.voz = '1';
    const id = c.id || (c.id = 'campo' + Math.random().toString(36).slice(2, 8)), lab = (document.querySelector(`label[for="${id}"]`) || {}).textContent || 'este cuadro';
    const bar = document.createElement('div'); bar.className = 'voz';
    const dict = puedeDictar() && !c.readOnly && !c.disabled;
    const q = esc(lab.replace(/\s+/g, ' ').trim());
    bar.innerHTML = (dict ? `<button type="button" class="btn sm vozb" data-voz-act="dictar" data-que="en ${q}" aria-pressed="false"><span aria-hidden="true">🎤</span> Dictar<span class="sr"> en ${q}</span></button>` : '')
      + (TTS ? `<button type="button" class="btn sm vozb" data-voz-act="leer" data-que="${q}" aria-pressed="false"><span aria-hidden="true">🔊</span> Escuchar<span class="sr"> ${q}</span></button>` : '')
      + (dict ? '<span class="hint voz-estado" role="status" aria-live="polite"></span>' : '');
    if (!bar.children.length) return;
    c.insertAdjacentElement('afterend', bar);
  });
  if (TTS) root.querySelectorAll(LEIBLES).forEach(el => {
    if (el.dataset.leerOk || el.closest('[data-leer-ok]') !== el && el.parentElement && el.parentElement.closest('[data-leer-ok]')) return;
    el.dataset.leerOk = '1';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm vozb leerb'; b.dataset.vozAct = 'leerBloque'; b.setAttribute('aria-pressed', 'false');
    b.dataset.que = el.dataset.leerTitulo || 'este texto'; b.innerHTML = '<span aria-hidden="true">🔊</span> Escuchar<span class="sr"> ' + esc(b.dataset.que) + '</span>';
    el.insertAdjacentElement(el.classList.contains('hscroll') ? 'beforebegin' : 'afterbegin', b);
    if (el.classList.contains('hscroll')) b.dataset.leerSig = '1';
  });
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-voz-act]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  const act = b.dataset.vozAct;
  if (act === 'leerBloque') {
    const el = b.dataset.leerSig ? b.nextElementSibling : b.parentElement;
    // innerText sobre el elemento visible respeta los saltos de línea; se ocultan un instante los botones de voz.
    const ocultos = [...el.querySelectorAll('button, .voz, select')]; ocultos.forEach(x => x.classList.add('voz-oculto'));
    const t = el.innerText; ocultos.forEach(x => x.classList.remove('voz-oculto'));
    hablar(t.replace(/\n+/g, '. ').replace(/\.\s*\./g, '.'), b, 'es-AR'); return;
  }
  const campo = b.parentElement.previousElementSibling; if (!campo) return;
  if (act === 'leer') hablar(campo.value, b, idiomaVoz());
  else if (act === 'dictar') dictar(campo, b, b.parentElement.querySelector('.voz-estado'));
}, true);
new MutationObserver(() => { if (mejorarCampos.pend) return; mejorarCampos.pend = (window.requestAnimationFrame || (f => setTimeout(f, 16)))(() => { mejorarCampos.pend = 0; mejorarCampos(document); }); }).observe(document.body, { childList: true, subtree: true });

/* ---------- bitácora: todos los encuentros, plegables, con filtros ---------- */
function encFiltrados(a) {
  const qn = norm(encQ);
  let L = encDe(a.id).filter(e => encF === 'todos' || (encF === 'ob' ? TT[e.tipo]?.ob : !TT[e.tipo]?.ob));
  if (qn) L = L.filter(e => norm([e.temas, e.sugerencias, e.material, e.proximos, e.enlace, (TT[e.tipo] || TT.otra).t, Object.keys(e.pedidos || {}).join(' ')].join(' ')).includes(qn));
  L.sort((x, y) => (String(x.fecha).localeCompare(String(y.fecha)) || String(x.creado).localeCompare(String(y.creado))) * (encOrden === 'asc' ? 1 : -1));
  return L;
}
function encListHTML(a, paraAlumno) {
  const todos = encDe(a.id), L = encFiltrados(a);
  if (!todos.length) return `<div class="card empty"><p>${paraAlumno ? 'Todavía no hay encuentros registrados.' : 'Sin encuentros registrados.'}</p></div>`;
  if (!L.length) return '<p class="hint">Ningún encuentro coincide con el filtro o la búsqueda.</p>';
  if (!encOpen || encOpen.alumno !== a.id) { encOpen = new Set([todos[0].id]); encOpen.alumno = a.id; }
  return L.map(e => {
    const t = TT[e.tipo] || TT.otra, CR = critId(e.alumno_id), nc = paraAlumno ? 0 : cambiosEnc.filter(c => c.encuentro_id === e.id).length;
    return `<details class="encd ${t.ob ? 'ob' : ''}" data-id="${esc(e.id)}" ${encOpen.has(e.id) ? 'open' : ''}><summary><span class="encd-f">${esc(fcorta(e.fecha))}</span><span class="encd-t"><b>${esc(t.t)}</b> <span class="hint">${esc(t.d)}</span></span><span class="encd-c">${t.ob ? '<span class="chip">Obligatoria</span>' : ''}${e.duracion_min ? `<span class="chip">${esc(hm(e.duracion_min))}</span>` : ''}${e.crit ? `<span class="chip">Criterios ${tot(e.crit, CR)}/${totMax(CR)}</span>` : ''}${!paraAlumno && t.ob ? `<span class="rpf ${e.registrado_rpf ? 'ok' : 'no'}">${e.registrado_rpf ? 'En el formulario' : 'Falta en el formulario'}</span>` : ''}${nc ? `<span class="chip">Editado ${nc === 1 ? '1 vez' : nc + ' veces'}</span>` : ''}</span></summary>
    ${encHTML(e, paraAlumno, { compacto: true })}</details>`;
  }).join('');
}
function bitacoraHTML(a, paraAlumno) {
  encCtx = { id: a.id, paraAlumno };
  const n = encDe(a.id).length, nob = encDe(a.id).filter(e => TT[e.tipo]?.ob).length;
  const fb = (v, t) => `<button type="button" class="${encF === v ? 'on' : ''}" aria-pressed="${encF === v}" data-act="encF" data-v="${v}">${t}</button>`;
  return `<section class="card bitacora"><div class="top"><h2 class="h3" style="margin:0">${paraAlumno ? 'Mis encuentros' : 'Bitácora de encuentros'} · ${n}</h2><div class="acts">${paraAlumno ? '' : '<button class="btn acc" type="button" data-act="newE">+ Registrar encuentro</button>'}<button class="btn" type="button" data-act="encPrint">Imprimir bitácora</button></div></div>
  <p class="hint">${paraAlumno ? 'Todo lo que se trató en cada encuentro con tu docente.' : 'El registro completo de cada encuentro. Tocá un encuentro para ver u ocultar el detalle.'}</p>
  <div class="encbar"><div class="estados" role="group" aria-label="Filtrar encuentros">${fb('todos', 'Todos <b>' + n + '</b>')}${fb('ob', 'Reflexiones obligatorias <b>' + nob + '</b>')}${fb('cons', 'Consultas <b>' + (n - nob) + '</b>')}</div>
  <div class="encbusca"><label for="encQ" class="sr">Buscar en los encuentros</label><input id="encQ" type="search" placeholder="Buscar: F1, metodología, fuentes…" value="${esc(encQ)}"></div>
  <div class="acts"><button class="btn sm" type="button" data-act="encOrd">${encOrden === 'desc' ? 'Orden: más reciente primero' : 'Orden: del primero al último'}</button><button class="btn sm" type="button" data-act="encAll">Desplegar todos</button><button class="btn sm" type="button" data-act="encNone">Plegar todos</button></div></div>
  <p class="hint" id="encCuenta" role="status">${encFiltrados(a).length === n ? '' : 'Mostrando ' + encFiltrados(a).length + ' de ' + n}</p>
  <div id="encList" class="enclist">${encListHTML(a, paraAlumno)}</div></section>`;
}
function ultimoEncHTML(a, paraAlumno) {
  const es = encDe(a.id); if (!es.length) return '';
  const e = es[0], t = TT[e.tipo] || TT.otra;
  return `<div class="log"><h3>Último encuentro · ${esc(fcorta(e.fecha))} · ${esc(t.t)}</h3>${encHTML(e, paraAlumno)}<button class="btn" type="button" data-tab="enc" style="margin-top:12px">Ver ${es.length === 1 ? 'el encuentro' : 'los ' + es.length + ' encuentros'}</button></div>`;
}
function pintarEncList() {
  const a = encCtx && alumnos.find(x => x.id === encCtx.id); if (!a) return;
  const l = $('#encList'); if (l) l.innerHTML = encListHTML(a, encCtx.paraAlumno);
  const c = $('#encCuenta'), n = encDe(a.id).length, m = encFiltrados(a).length; if (c) c.textContent = m === n ? '' : 'Mostrando ' + m + ' de ' + n;
}
document.addEventListener('toggle', ev => { const d = ev.target; if (!d.classList || !d.classList.contains('encd')) return; if (!encOpen) encOpen = new Set(); d.open ? encOpen.add(d.dataset.id) : encOpen.delete(d.dataset.id); }, true);
document.addEventListener('input', ev => { if (ev.target.id === 'encQ') { encQ = ev.target.value; pintarEncList(); } });
function imprimirBitacora(a) {
  const C = critDe(a), L = encDe(a.id).slice().sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)) || String(x.creado).localeCompare(String(y.creado)));
  const B = (t, v) => v ? `<h4>${esc(t)}</h4><p>${esc(v).replace(/\n/g, '<br>')}</p>` : '';
  const cuerpo = L.map(e => {
    const t = TT[e.tipo] || TT.otra, camb = cambiosEnc.filter(c => c.encuentro_id === e.id);
    return `<section><h3>${esc(fcorta(e.fecha))} · ${esc(t.t)} (${esc(t.d)})${t.ob ? ' · Obligatoria' : ''}</h3><p class="m">Duración: ${e.duracion_min ? esc(hm(e.duracion_min)) : 'sin dato'}${e.autor ? ' · Registró: ' + esc(nomDoc(e.autor)) : ''}${t.ob ? ' · Formulario EE/RPF: ' + (e.registrado_rpf ? 'anotado' : 'falta anotar') : ''}</p>
    ${e.crit ? `<h4>Criterios estimados</h4><p>${C.map(x => x.k + ' ' + (pv(e.crit, x.k) ?? '–') + '/' + x.max).join(' · ')} · Total ${tot(e.crit, C)}/${totMax(C)}</p>` : ''}
    ${e.pedidos && Object.keys(e.pedidos).length ? `<h4>Pedido al alumno</h4><p>${Object.entries(e.pedidos).map(([k, v]) => (v ? '✓ ' : '✗ ') + esc(k)).join('<br>')}</p>` : ''}
    ${B('Temas tratados', e.temas)}${B('Sugerencias y preguntas dadas', e.sugerencias)}${B('Material entregado', [e.material, e.enlace].filter(Boolean).join(' · '))}${B('Próximos pasos' + (e.proxima_fecha ? ' (para el ' + fcorta(e.proxima_fecha) + ')' : ''), e.proximos)}
    ${camb.length ? `<h4>Cambios después de registrarlo</h4><p>${camb.map(c => esc(fcorta(String(c.cuando).slice(0, 10)) + ' ' + String(c.cuando).slice(11, 16) + ' · ' + (c.quien ? nomDoc(c.quien) : 'Sin dato') + ': ' + (c.campos || []).join(', '))).join('<br>')}</p>` : ''}</section>`;
  }).join('') || '<p>Sin encuentros registrados.</p>';
  const min = L.reduce((s, e) => s + (Number(e.duracion_min) || 0), 0);
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Bitácora · ${esc(a.codigo)}</title><style>
  body{font:12pt/1.5 Georgia,'Times New Roman',serif;color:#111;margin:2cm}h1{font-size:18pt;margin:0 0 4pt}h2{font-size:12pt;font-weight:normal;color:#444;margin:0 0 14pt}
  h3{font-size:13pt;margin:18pt 0 2pt;border-top:1px solid #999;padding-top:10pt}h4{font-size:10.5pt;margin:8pt 0 2pt;font-family:Arial,sans-serif}p{margin:0 0 4pt}.m{color:#444;font-size:10pt;font-family:Arial,sans-serif}
  section{break-inside:avoid-page}.pi{border:1px solid #999;padding:8pt;margin:8pt 0}footer{margin-top:24pt;font-size:9pt;color:#555}</style></head><body>
  <h1>Bitácora de encuentros · ${esc(a.codigo)}${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''}</h1>
  <h2>${esc(descAsig(a) || 'Asignatura sin definir')} · ${a.promocion ? esc(nomPromo(a.promocion)) : 'Sin promoción'} · Docente: ${a.supervisor ? esc(nomDoc(a.supervisor)) : 'sin asignar'} · ${L.length} encuentro${L.length === 1 ? '' : 's'} · ${esc(hm(min))} de supervisión</h2>
  <div class="pi"><b>Pregunta de investigación:</b> ${a.pregunta ? esc(a.pregunta) : 'todavía sin formular'}</div>${cuerpo}
  <footer>Seguimiento de Monografía · impreso el ${esc(fcorta(today()))}</footer></body></html>`;
  const fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
  const d = fr.contentWindow.document; d.open(); d.write(trHTML(html)); d.close();
  setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast('No se pudo abrir la impresión en este navegador.'); } setTimeout(() => fr.remove(), 60000); }, 300);
}

/* ---------- registro para el formulario EE/RPF ---------- */
const MESES_L = LANG === 'en' ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const iniciales = n => String(n || '').split(/\s+/).filter(w => w && !/^(de|del|la|los|las|y)$/i.test(w)).map(w => w[0].toUpperCase()).join('').slice(0, 3);
// Año del Programa del Diploma: año 2 = los 12 meses anteriores a la convocatoria de la promoción.
function anioPD(a, fecha) {
  const p = nomPromo(a.promocion).toLowerCase(), m = p.match(/([a-zá-ú]+)\s+(\d{4})/); if (!m) return null;
  const MS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], ME = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const mi = MS.indexOf(m[1]) >= 0 ? MS.indexOf(m[1]) : ME.indexOf(m[1]); if (mi < 0) return null;
  const [y, mo] = String(fecha).slice(0, 7).split('-').map(Number), dif = (Number(m[2]) * 12 + mi) - (y * 12 + mo - 1);
  return dif <= 12 ? 2 : dif <= 24 ? 1 : null;
}
function rpfLinea(a, k) {
  const e = encDe(a.id).find(x => x.tipo === k), nom = (TT[k] || TT.otra).t;
  if (!e) return { nom, txt: nom + (LANG === 'en' ? ': pending' : ': pendiente'), e: null };
  const [y, mo] = String(e.fecha).slice(0, 7).split('-').map(Number), ap = anioPD(a, e.fecha), ini = iniciales(nomDoc(e.autor && docentes.some(d => d.email === e.autor) ? e.autor : a.supervisor));
  if (LANG === 'en') return { nom, e, ap, ini, mes: MESES_L[mo - 1] + ' ' + y, txt: `${nom}: ${MESES_L[mo - 1]} ${y} · ${ap ? 'DP year ' + ap : 'DP year not calculated'} · supervisor initials ${ini}` };
  return { nom, e, ap, ini, mes: MESES_L[mo - 1] + ' de ' + y, txt: `${nom}: ${MESES_L[mo - 1]} de ${y} · ${ap ? 'año ' + ap + ' del PD' : 'año del PD sin calcular'} · iniciales ${ini}` };
}
function rpfHTML(a) {
  const ks = ORDEN.filter(k => TT[k].ob); if (!ks.length) return '';
  const L = ks.map(k => rpfLinea(a, k));
  return `<section class="card rpf" style="margin-top:16px"><div class="top"><h3 style="margin:0">Registro para el formulario EE/RPF</h3><button class="btn sm" type="button" data-act="rpfCopiar" data-id="${esc(a.id)}">Copiar las tres</button></div>
  <p class="hint">Lo que va en el formulario de reflexión y progreso: mes, año del Programa del Diploma e iniciales del supervisor. El año del PD se calcula con la promoción${a.promocion ? ' (' + esc(nomPromo(a.promocion)) + ')' : ', que este alumno todavía no tiene'}: revisalo antes de copiar.</p>
  <ul class="rpflist">${L.map(l => `<li><b>${esc(l.nom)}</b>${l.e ? `<span>${esc(l.mes)} · ${l.ap ? 'Año ' + l.ap + ' del PD' : 'Año del PD: revisar'} · Iniciales: ${esc(l.ini)}</span><span>${l.e.registrado_rpf ? '<span class="cta ok">Anotado en el formulario</span>' : `<button class="btn sm" type="button" data-act="rpfMarcar" data-id="${esc(l.e.id)}">Marcar como anotado</button>`}</span>` : '<span class="hint">Pendiente: todavía no se registró</span>'}</li>`).join('')}</ul></section>`;
}

function fichaAsigHTML(a) {
  if (!a.asignatura1) return '<p class="tema"><span class="alerta">Asignatura sin definir</span></p>';
  const nc = [a.cursa1 === false ? nomAsig(a.asignatura1) : null, a.itinerario === 'interdisciplinario' && a.cursa2 === false ? nomAsig(a.asignatura2) : null].filter(Boolean);
  return `<p class="tema">${esc(descAsig(a))}${a.idioma ? ' · ' + esc(IDIOMAS[a.idioma] || a.idioma) : ''}${a.promocion ? ' · Promoción ' + esc(nomPromo(a.promocion)) : ''}</p>${nc.length ? `<p class="aviso">No cursa ${esc(nc.join(' ni '))}. El IB recomienda hacer la monografía en una asignatura que se cursa.</p>` : ''}`;
}
function historialHTML(a) {
  const h = hist.filter(x => x.alumno_id === a.id);
  if (!h.length) return '';
  return `<details class="hist"><summary class="sumario">Historial de cambios (${h.length})</summary><ol>${h.map(x => `<li><span class="hint">${esc(fcorta(x.fecha))}${x.autor ? ' · ' + esc(nomDoc(x.autor)) : ''}</span><br>${esc(x.cambio)}${x.motivo ? `<br><span class="hint">Motivo: ${esc(x.motivo)}</span>` : ''}</li>`).join('')}</ol></details>`;
}
function renderPerfil() {
  const d = docentes.find(x => x.email === email) || { email }, mis = [...(docAsig[email] || [])], n = activosDe(email);
  $('#meta').textContent = email;
  const g = gruposAsig(x => mis.includes(x.codigo));
  $('#app').innerHTML = `<div class="solo"><section class="card perfil">
  <h2 style="font-size:28px">Mi perfil</h2><p class="hint">${esc(d.nombre || email)} · ${esc(email)}</p>
  <h3>Monografías que puedo seguir</h3>
  <p class="hint">Contá a todos tus alumnos de Monografía: el seguimiento dura los dos años del Programa del Diploma. La coordinación no te asigna más alumnos que este número, y también lo puede ajustar.</p>
  <div class="cupo"><label for="miCupo">Cantidad (de 1 a 10)</label><div class="fila"><input id="miCupo" type="number" inputmode="numeric" min="1" max="10" step="1" value="${d.cupo ?? ''}" aria-describedby="feCupo hCupo"><button class="btn pri" type="button" data-act="guardarCupo">Guardar</button></div>
  <p class="ferr" id="feCupo" role="alert"></p>
  <p class="hint" id="hCupo">${d.cupo == null ? '' : `Tenés ${n} alumno${n === 1 ? '' : 's'} asignado${n === 1 ? '' : 's'}: te ${d.cupo - n === 1 ? 'queda 1 lugar' : 'quedan ' + Math.max(0, d.cupo - n) + ' lugares'}.`}</p></div>
  ${d.cupo == null ? '<p class="aviso">Todavía no indicaste tu cupo. Hasta que lo cargues, la coordinación no te puede asignar alumnos.</p>' : ''}
  <h3>Mis alumnos asignados</h3>
  ${(() => { const mios = alumnos.filter(a => a.supervisor === email); return mios.length ? `<p class="hint">${n} de ${d.cupo ?? '–'} lugares ocupados. Los de promociones finalizadas no cuentan.</p><ul class="mis">${mios.map(a => { const e = estadoAlumno(a); return `<li><button type="button" class="link" data-abrir="${esc(a.id)}"><b>${esc(a.codigo)}</b></button>${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''}<br><span class="hint">${esc(descAsig(a) || 'Asignatura sin definir')}${a.promocion ? ' · ' + esc(nomPromo(a.promocion)) : ''}${promoFinalizada(a.promocion) ? ' (finalizada)' : ''}</span><br>${badgeEstado(e)}</li>`; }).join('')}</ul>` : '<p class="hint">Todavía no tenés alumnos asignados. Te los asigna la coordinación.</p>'; })()}
  <h3>Mis asignaturas</h3>
  <p class="hint">Las asignaturas del IB en las que podés supervisar. Las define la coordinación: si falta alguna, pedíselo.</p>
  ${g.length ? g.map(x => `<p class="grupo">${esc(x.grupo)}</p><div class="chips">${x.items.map(i => `<span class="chip">${esc(i.nombre)}</span>`).join('')}</div>`).join('') : '<p class="aviso">Todavía no tenés asignaturas cargadas. Sin asignaturas, la coordinación no te puede asignar alumnos.</p>'}
  </section></div>`;
}
async function guardarCupo() {
  const inp = $('#miCupo'), v = Number(inp.value), n = activosDe(email);
  $('#feCupo').textContent = ''; inp.setAttribute('aria-invalid', 'false');
  let err = '';
  if (inp.value === '' || !Number.isInteger(v) || v < 1 || v > 10) err = 'Escribí un número entero entre 1 y 10.';
  else if (v < n) err = `Ya tenés ${n} alumnos asignados. Para bajar a ${v}, pedile a la coordinación que reasigne alguno.`;
  if (err) { $('#feCupo').textContent = err; inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
  await q(sb.rpc('fijar_mi_cupo', { p_cupo: v }));
  toast('Cupo guardado: ' + v + (v === 1 ? ' monografía' : ' monografías'));
  await recargar();
}

function renderAlumno() {
  const a = alumnoActual();
  $('#meta').textContent = a ? a.email : email;
  if (!a) { $('#app').innerHTML = '<div class="solo"><div class="card empty"><h2>Sin datos</h2><p>Tu docente todavía no te registró.</p></div></div>'; return; }
  let main = tabsHTML([['avance', 'Mi avance'], ['enc', `Mis encuentros (${encDe(a.id).length})`], ['refl', 'Mis reflexiones'], ['pi', 'Mi pregunta']]);
  if (tab === 'enc') main += bitacoraHTML(a, true);
  if (tab === 'avance') {
    const sc = escala(a.id), es = encDe(a.id), nx = sc.next;
    main += recordatorioAlumnoHTML(a) + agendaAlumnoHTML(a) + plazosAlumnoHTML(a) + previstaHTML(a, true);
    main += `<section class="card"><h2>${esc(a.codigo)}${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''}</h2><p class="tema">${esc(a.tema || 'Tema sin definir')}</p><p class="tema">Tu docente: ${esc(nomDoc(a.supervisor))}</p>${a.asignatura1 ? `<p class="tema">Asignatura: ${esc(descAsig(a))}${a.promocion ? ' · Promoción ' + esc(nomPromo(a.promocion)) : ''}</p>` : ''}
    <div class="pi"><b>Tu pregunta de investigación (registrada por tu docente)</b>${a.pregunta ? esc(a.pregunta) : '<span style="color:var(--mute)">Todavía sin formular. Trabajala en “Mi pregunta”.</span>'}</div>
    ${sc.html}
    ${nx ? `<div class="guia"><b>Tu próximo encuentro: ${esc(TT[nx].t)} · ${esc(TT[nx].d)}${TT[nx].ob ? ' (obligatorio)' : ''} — ${esc(TT[nx].et)}</b><b>Traé</b><ul>${TT[nx].pedir.map(x => '<li>' + esc(x) + '</li>').join('')}</ul></div>` : '<div class="guia"><b>Completaste los seis encuentros.</b></div>'}
    ${critHTML(a.id, true)}</section>
    ${ultimoEncHTML(a, true)}`;
  } else if (tab === 'refl') {
    const rs = reflex.filter(r => r.alumno_id === a.id);
    main += `<section class="card"><h2 style="font-size:28px">Mi espacio de reflexión</h2>
    <p class="hint">Anotá decisiones, obstáculos, cambios en tu pregunta y lo que vas aprendiendo. Tu docente puede leerlo. Al final te va a servir para escribir tu comentario de reflexión de 500 palabras (criterio E).</p>
    <label for="rFecha">Fecha</label><input id="rFecha" type="date" value="${today()}">
    <label for="rTexto">¿Qué decidiste, qué te costó y qué aprendiste?</label><textarea id="rTexto" style="min-height:140px" placeholder="p. ej., Cambié la métrica F1 por RMSE porque mi modelo predice un número. Me di cuenta al leer…"></textarea>
    <p class="wc" id="rWc">0 palabras</p>
    <div class="acts"><button class="btn acc" type="button" data-act="saveR">Guardar entrada</button></div></section>
    ${rs.map(r => reflHTML(r, true)).join('') || '<div class="card empty" style="margin-top:12px"><p>Todavía no escribiste entradas.</p></div>'}`;
  } else {
    main += formPIHTML(borradorPI || props[a.id]?.datos || {});
  }
  $('#app').innerHTML = `<div class="solo">${main}</div>`;
  if (tab === 'pi') pintarPI();
}

/* ---------- eventos generales ---------- */
document.addEventListener('click', async ev => {
  const tb = ev.target.closest('[data-tab]');
  if (tb && !tb.closest('#panel')) {
    if (rol === 'estudiante' && tab === 'pi' && piSucio) borradorPI = leerPI();
    tab = tb.dataset.tab; render(); return;
  }
  const cb = ev.target.closest('[data-como]');
  if (cb) { verComo(cb.dataset.como); return; }
  const fe = ev.target.closest('[data-fest]');
  if (fe) { filtroEstado = fe.dataset.fest; render(); return; }
  const atb = ev.target.closest('[data-atab]');
  if (atb) { adminTab = atb.dataset.atab; vista = 'panel'; render(); const h = document.getElementById('admTabs'); if (h && h.scrollIntoView) h.scrollIntoView({ block: 'start' }); const bt = h && h.querySelector('.on'); if (bt) bt.focus(); return; }
  const vb = ev.target.closest('[data-vista]');
  if (vb) { vista = vb.dataset.vista; render(); window.scrollTo({ top: 0 }); return; }
  const ab = ev.target.closest('[data-abrir]');
  if (ab) { sel = ab.dataset.abrir; filtro = 'todos'; vista = 'reg'; tab = 'seg'; render(); window.scrollTo({ top: 0 }); return; }
  const r = ev.target.closest('.rail button');
  if (r) { sel = r.dataset.id; tab = 'seg'; render(); window.scrollTo({ top: 0 }); return; }
  const b = ev.target.closest('[data-act]'); if (!b || b.closest('#panel') || b.closest('#dlg')) return;
  const act = b.dataset.act, a = (b.dataset.id && alumnos.find(x => x.id === b.dataset.id)) || (esDoc() ? alumnos.find(x => x.id === sel) : alumnoActual());
  if (como && como.rol === 'estudiante' && ['saveR', 'editR', 'delR', 'savePI', 'aplicarMet'].includes(act)) { toast('Vista previa: solo el alumno puede escribir acá.'); return; }
  if (act === 'guardarCupo' && como && email !== emailReal) { toast('Vista previa: el cupo lo indica cada docente desde su cuenta.'); return; }
  try {
    if (act === 'newA') formAlumno();
    else if (act === 'editA' && a) formAlumno(a);
    else if (act === 'delA' && a) confirmar(`¿Borrar a ${a.codigo} con todos sus encuentros, estimaciones, reflexiones y su propuesta? No se puede deshacer.`, async () => { await q(sb.from('alumnos').delete().eq('id', a.id)); sel = null; toast('Alumno borrado'); await recargar(); });
    else if (act === 'newD') formDocente();
    else if (act === 'editD') formDocente(docentes.find(x => x.email === b.dataset.id));
    else if (act === 'delD') { const d = docentes.find(x => x.email === b.dataset.id); if (d) confirmar(`¿Quitar a ${d.nombre || d.email} como docente? Ya no va a poder ingresar al registro.`, async () => { await q(sb.from('docentes').delete().eq('email', d.email)); toast('Docente quitado'); await recargar(); }); }
    else if (act === 'blanq') blanquear(b.dataset.id);
    else if (act === 'guardarCupo') await guardarCupo();
    else if (act === 'newAg') formAgenda();
    else if (act === 'encF') { encF = b.dataset.v; render(); const x = document.querySelector(`[data-act=encF][data-v="${encF}"]`); if (x) x.focus(); }
    else if (act === 'encOrd') { encOrden = encOrden === 'desc' ? 'asc' : 'desc'; render(); const x = document.querySelector('[data-act=encOrd]'); if (x) x.focus(); }
    else if (act === 'encAll' || act === 'encNone') { document.querySelectorAll('details.encd').forEach(d => { d.open = act === 'encAll'; }); }
    else if (act === 'encPrint' && a) imprimirBitacora(a);
    else if (act === 'rpfCopiar') { const al = alumnos.find(x => x.id === b.dataset.id); if (al) { const t = (LANG === 'en' ? 'EE/RPF form · ' : 'Formulario EE/RPF · ') + al.codigo + '\n' + ORDEN.filter(k => TT[k].ob).map(k => rpfLinea(al, k).txt).join('\n'); try { await navigator.clipboard.writeText(t); toast('Copiado: pegalo en el formulario'); } catch (er) { toast('No se pudo copiar en este navegador'); } } }
    else if (act === 'rpfMarcar') { await q(sb.from('encuentros').update({ registrado_rpf: true }).eq('id', b.dataset.id)); toast('Marcado como anotado en el formulario'); await recargar(); }
    else if (act === 'plazosP') formPlazos(promos.find(x => x.codigo === b.dataset.id));
    else if (act === 'critP' || act === 'critEdit') { if (act === 'critP') { adminTab = 'criterios'; render(); } formCritPromo(promos.find(x => x.codigo === b.dataset.id)); }
    else if (act === 'critCopy') formCopiarCrit(promos.find(x => x.codigo === b.dataset.id));
    else if (act === 'editP') formEditPromo(promos.find(x => x.codigo === b.dataset.id));
    else if (act === 'delP') { const p = promos.find(x => x.codigo === b.dataset.id); if (p) { const n = alumnos.filter(x => x.promocion === p.codigo).length; if (n) toast(`${p.nombre} tiene ${n} alumno${n === 1 ? '' : 's'}: no se puede borrar. Pasalos a otra promoción o usá “Finalizar”.`); else { $('#dlgYes').textContent = 'Borrar'; confirmar(`¿Borrar la promoción ${p.nombre} y sus fechas límite? No tiene alumnos. No se puede deshacer.`, async () => { await q(sb.from('promociones').delete().eq('codigo', p.codigo)); toast('Promoción borrada'); await recargar(); }); } } }
    else if (act === 'cargaVarios') formCargaVarios();
    else if (act === 'asigBloque') formAsignarBloque();
    else if (act === 'selTodos') { const ids = [...document.querySelectorAll('.selA')].map(x => x.dataset.id); const todos = ids.every(i => selA.has(i)); ids.forEach(i => todos ? selA.delete(i) : selA.add(i)); render(); }
    else if (act === 'borrarPrueba') { $('#dlgYes').textContent = 'Borrar'; confirmar('¿Borrar los alumnos de prueba (correos que terminan en .prueba@example.com) y el “Docente de prueba”, con todos sus encuentros? No se puede deshacer.', async () => { const n = await q(sb.rpc('borrar_datos_prueba')); toast('Datos de prueba borrados: ' + (n || 0) + (n === 1 ? ' alumno' : ' alumnos')); await recargar(); }); }
    else if (act === 'exportar') exportarPlanilla();
    else if (act === 'prevCargar') { const al = alumnos.find(x => x.id === b.dataset.id); if (al) formPrevista(al); }
    else if (act === 'entReg') { const al = alumnos.find(x => x.id === b.dataset.id); if (al) formEntrega(al, b.dataset.k); }
    else if (act === 'entPro') { const al = alumnos.find(x => x.id === b.dataset.id); if (al) formProrroga(al, b.dataset.k); }
    else if (act === 'entProQ') { const al = alumnos.find(x => x.id === b.dataset.id); if (al) { await q(sb.from('entregas').update({ prorroga: null, motivo: null }).eq('alumno_id', al.id).eq('tipo', b.dataset.k)); toast('Prórroga quitada'); await recargar(); } }
    else if (act === 'entAnu') { const al = alumnos.find(x => x.id === b.dataset.id); if (al) { await q(sb.from('entregas').update({ entregado: null }).eq('alumno_id', al.id).eq('tipo', b.dataset.k)); toast('Entrega anulada'); await recargar(); } }
    else if (act === 'umbrales') formUmbrales();
    else if (act === 'traspaso') formTraspaso(docentes.find(x => x.email === b.dataset.id));
    else if (act === 'editAg') formAgenda(agenda.find(x => x.id === b.dataset.id));
    else if (act === 'regAg') { const x = agenda.find(y => y.id === b.dataset.id); if (x) formEnc(null, x); }
    else if (act === 'canAg') { const x = agenda.find(y => y.id === b.dataset.id); if (x) { $('#dlgYes').textContent = 'Cancelar encuentro'; confirmar(`¿Cancelar ${tituloAg(x)} del ${fDiaLargo(x.inicio)}? Desaparece de la agenda del alumno.`, async () => { await q(sb.from('agenda').update({ estado: 'cancelado' }).eq('id', x.id)); toast('Encuentro cancelado'); await recargar(); }); } }
    else if (act === 'ics') { const x = agenda.find(y => y.id === b.dataset.id); if (x) descargarICS(x); }
    else if (act === 'newP') formPromocion();
    else if (act === 'finP' || act === 'reabP') { const p = promos.find(x => x.codigo === b.dataset.id); if (p) { const fin = act === 'finP', n = alumnos.filter(a => a.promocion === p.codigo).length; $('#dlgYes').textContent = fin ? 'Finalizar' : 'Reabrir'; confirmar(fin ? `¿Finalizar la promoción ${p.nombre}? Sus ${n} alumno${n === 1 ? '' : 's'} dejan de ocupar lugar en el cupo de sus docentes. Sus registros se conservan.` : `¿Reabrir la promoción ${p.nombre}? Sus ${n} alumno${n === 1 ? '' : 's'} vuelven a ocupar lugar en el cupo de sus docentes.`, async () => { await q(sb.from('promociones').update({ finalizada: fin }).eq('codigo', p.codigo)); toast(fin ? 'Promoción finalizada' : 'Promoción reabierta'); await recargar(); }); } }
    else if (act === 'newE') formEnc();
    else if (act === 'editE') formEnc(encuentros.find(x => x.id === b.dataset.id));
    else if (act === 'delE') confirmar('¿Borrar este encuentro y su estimación de criterios? No se puede deshacer.', async () => { await q(sb.from('encuentros').delete().eq('id', b.dataset.id)); toast('Encuentro borrado'); await recargar(); });
    else if (act === 'inf' && a) formInforme(a);
    else if (act === 'saveR') await guardarReflexion(null);
    else if (act === 'editR') formReflexion(reflex.find(x => x.id === b.dataset.id));
    else if (act === 'delR') confirmar('¿Borrar esta entrada de tu espacio de reflexión?', async () => { await q(sb.from('reflexiones').delete().eq('id', b.dataset.id)); toast('Entrada borrada'); await recargar(); });
    else if (act === 'savePI') await guardarPI();
    else if (act === 'aplicarMet') { const s = sugerirMet(); if (s) { for (const x of document.querySelectorAll('[name=met]')) x.checked = s.m.includes(x.value); piSucio = true; pintarPI(); toast('Métricas marcadas. Ahora nombralas en tu pregunta.'); } }
  } catch (e) { toast('No se pudo completar: ' + msgDb(e)); }
});
function msgDb(e) {
  const m = String(e && e.message || e || '');
  if (/foreign key/i.test(m) && /docentes/i.test(m)) return 'este docente todavía supervisa alumnos. Reasignalos a otro docente antes de quitarlo.';
  if (/row-level security/i.test(m)) return 'no tenés permiso para hacer ese cambio.';
  if (/duplicate key/i.test(m)) return 'ese correo ya está registrado.';
  if (/check constraint/i.test(m) && /cupo/i.test(m)) return 'el cupo tiene que ser un número entre 1 y 10.';
  if (/agenda_tipo_unico/i.test(m)) return 'ese encuentro ya está agendado. Cambiá su fecha en lugar de agendarlo de nuevo.';
  return m;
}
document.addEventListener('change', e => {
  if (e.target.id === 'fFiltro') { filtro = e.target.value; sel = null; render(); }
  if (e.target.id === 'fPanel') { filtroPanel = e.target.value; render(); }
  if (e.target.id === 'verComoSel') verComo(e.target.value);
  if (e.target.id === 'fEstado') { filtroEstado = e.target.value; render(); }
  if (e.target.id === 'miCupo') { $('#feCupo').textContent = ''; e.target.setAttribute('aria-invalid', 'false'); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'rTexto') $('#rWc').textContent = palabras(e.target.value) + ' palabras';
  if (e.target.closest && e.target.closest('#fPI')) { piSucio = true; if (e.target.name === 'areaChip') $('#piArea').value = e.target.value; pintarPI(); }
});
window.addEventListener('beforeunload', e => { if (piSucio) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- panel y diálogo ---------- */
let onSave = null;
// Diálogos accesibles: foco adentro al abrir, Tab no se escapa, Esc cierra y el foco vuelve al botón que lo abrió.
let volverFocoPanel = null, volverFocoDlg = null;
const enfocables = el => [...el.querySelectorAll('button,[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
function openPanel(html, fn) {
  volverFocoPanel = document.activeElement;
  $('#panel').innerHTML = html; onSave = fn; $('#ov').hidden = false;
  const h = $('#panel').querySelector('h2'); if (h) h.id = 'panelTitulo';
  const f = $('#panel').querySelector('input:not([readonly]),textarea,select') || enfocables($('#panel'))[0]; if (f) f.focus();
}
function closePanel() {
  if (typeof pararVoz === 'function') pararVoz();
  $('#ov').hidden = true; $('#panel').innerHTML = ''; onSave = null;
  if (volverFocoPanel && volverFocoPanel.isConnected) volverFocoPanel.focus(); volverFocoPanel = null;
}
function cerrarDlg() {
  $('#dlg').hidden = true; $('#dlgYes').textContent = 'Borrar';
  if (volverFocoDlg && volverFocoDlg.isConnected) volverFocoDlg.focus(); volverFocoDlg = null;
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const cont = !$('#dlg').hidden ? $('#dlg .box') : !$('#ov').hidden ? $('#panel') : null; if (!cont) return;
  const f = enfocables(cont); if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && (i <= 0)) { e.preventDefault(); f.at(-1).focus(); }
  else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
});
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov' || e.target.dataset.act === 'close') closePanel(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#dlg').hidden) cerrarDlg(); else if (!$('#ov').hidden) closePanel(); } });
$('#panel').addEventListener('submit', async e => { e.preventDefault(); if (!onSave) return; const b = $('#panel').querySelector('[type=submit]'); if (b) b.disabled = true; try { await onSave(new FormData($('#panel'))); } catch (err) { toast('No se pudo guardar: ' + msgDb(err)); if (b) b.disabled = false; } });
function confirmar(t, fn) {
  volverFocoDlg = document.activeElement;
  $('#dlgT').textContent = t; $('#dlg').hidden = false; $('#dlgNo').focus();
  $('#dlgYes').onclick = async () => { const v = volverFocoDlg; volverFocoDlg = null; cerrarDlg(); try { await fn(); } catch (e) { toast('No se pudo: ' + msgDb(e)); } if (v && v.isConnected && $('#ov').hidden) v.focus(); };
}
$('#dlgNo').addEventListener('click', cerrarDlg);
$('#panel').addEventListener('change', e => {
  if (['itinerario', 'asignatura1', 'asignatura2', 'cursa1', 'cursa2', 'promocion'].includes(e.target.name)) actualizarFormAlumno();
  if (e.target.name === 'supervisor') { const rm = $('#rowMot'); if (rm && fA) rm.hidden = (e.target.value || null) === (fA.supervisor || null) && rm.hidden; if (rm && fA && (e.target.value || null) !== (fA.supervisor || null)) rm.hidden = false; $('#feDoc').textContent = ''; }
  if (e.target.id === 'et') { const g = $('#guiaE'); if (g) g.innerHTML = guiaHTML(e.target.value, null); const s = $('#eag'); if (s && !s.dataset.fijo) { const m = [...s.options].find(o => o.dataset.tipo === e.target.value); s.value = m ? m.value : ''; } }
  if (e.target.id === 'agt') $('#agAdic').hidden = e.target.value !== '__adic';
  if (e.target.dataset && e.target.dataset.crit) pintarCrit(e.target.dataset.crit);
});
$('#panel').addEventListener('input', () => { if ($('#infPrev')) pintarInforme(); });
$('#panel').addEventListener('click', async e => {
  if (e.target.id === 'infCopy' && infA) { try { await navigator.clipboard.writeText(informe(infA, optsInforme()).txt); toast('Informe copiado'); } catch (er) { toast('No se pudo copiar en este navegador'); } return; }
  if (e.target.id === 'infDl' && infA) { const r = informe(infA, optsInforme()); const url = URL.createObjectURL(new Blob([r.doc], { type: 'text/html' })); const l = document.createElement('a'); l.href = url; l.download = 'Informe_' + String(infA.codigo || 'alumno').replace(/[^\w\-]+/g, '_') + '_' + today() + '.html'; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); toast('Informe descargado. Abrilo y usá Imprimir para guardarlo como PDF.'); return; }
  const qb = e.target.closest('.qbtn'); if (!qb) return;
  const ta = $('#es'); if (!ta) return; ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + '• ' + qb.dataset.q; ta.focus();
});
const acts = `<div class="pact"><button class="btn" type="button" data-act="close">Cancelar</button><button class="btn pri" type="submit">Guardar</button></div>`;

/* ---------- ficha del alumno ---------- */
let fA = null; // alumno que se está editando
function opcionesAsig(sel, excluirTrans) {
  return '<option value="">Elegí una asignatura</option>' + gruposAsig(x => (x.activa || x.codigo === sel) && !(excluirTrans && x.transdisciplinaria)).map(g => `<optgroup label="${esc(g.grupo)}">${g.items.map(x => `<option value="${esc(x.codigo)}" ${x.codigo === sel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</optgroup>`).join('');
}
function formAlumno(a) {
  a = a || {}; fA = a; const p = priv[a.id] || {}, coord = rol === 'coordinador';
  const datosBase = `<label for="fe">Correo del alumno</label><input id="fe" name="email" type="email" required value="${esc(a.email)}" placeholder="alumno@dover.edu.ar" ${coord ? '' : 'readonly'}>
  <div class="row2"><div><label for="fc">Código o identificador</label><input id="fc" name="codigo" required value="${esc(a.codigo)}" placeholder="Alumno 03"></div><div><label for="fn">Nombre (opcional)</label><input id="fn" name="nombre" value="${esc(a.nombre)}"></div></div>`;
  const asignacion = coord ? `<fieldset class="bloque"><legend>Asignatura y docente</legend>
  <div class="row2"><div><label for="fprom">Promoción</label><select id="fprom" name="promocion"><option value="">Sin promoción</option>${promos.map(x => `<option value="${esc(x.codigo)}" ${a.promocion === x.codigo ? 'selected' : ''} ${x.finalizada && a.promocion !== x.codigo ? 'disabled' : ''}>${esc(x.nombre)}${x.finalizada ? ' (finalizada)' : ''}</option>`).join('')}</select></div>
  <div><label for="fidi">Idioma de la monografía</label><select id="fidi" name="idioma"><option value="">Sin definir</option>${Object.entries(IDIOMAS).map(([k, v]) => `<option value="${k}" ${a.idioma === k ? 'selected' : ''}>${v}</option>`).join('')}</select><p class="ferr" id="feIdi"></p></div></div>
  <p class="lbl1" id="lIt">Itinerario</p>
  <div class="seg" role="radiogroup" aria-labelledby="lIt"><label><input type="radio" name="itinerario" value="asignatura" ${a.itinerario !== 'interdisciplinario' ? 'checked' : ''}>Centrada en una asignatura</label><label><input type="radio" name="itinerario" value="interdisciplinario" ${a.itinerario === 'interdisciplinario' ? 'checked' : ''}>Interdisciplinaria</label></div>
  <div class="row2"><div><label for="fa1">Asignatura 1</label><select id="fa1" name="asignatura1">${opcionesAsig(a.asignatura1, false)}</select><label class="chk"><input type="checkbox" name="cursa1" ${a.cursa1 !== false ? 'checked' : ''}> La cursa en el Programa del Diploma</label><p class="ferr" id="feA1"></p></div>
  <div id="rowA2"><label for="fa2">Asignatura 2</label><select id="fa2" name="asignatura2">${opcionesAsig(a.asignatura2, true)}</select><label class="chk"><input type="checkbox" name="cursa2" ${a.cursa2 !== false ? 'checked' : ''}> La cursa en el Programa del Diploma</label><p class="ferr" id="feA2"></p></div></div>
  <p class="aviso" id="avCursa" hidden></p>
  <p class="lbl1" id="lDoc">Docente</p><div class="doclist" id="docList" role="radiogroup" aria-labelledby="lDoc" aria-describedby="hDoc"></div>
  <p class="hint" id="hDoc">Solo se puede elegir un docente que supervise al menos una de las asignaturas y tenga lugar en su cupo.</p><p class="ferr" id="feDoc"></p>
  ${a.id ? '<div id="rowMot" hidden><label for="fmot">Motivo del cambio</label><textarea id="fmot" name="motivo" style="min-height:60px" placeholder="Cambió de tema después de la Consulta 2"></textarea><p class="hint">Queda en el historial del alumno.</p></div>' : ''}</fieldset>`
  : `<div class="blk"><b>Asignatura y docente</b><p>${esc(descAsig(a) || 'Sin definir')}${a.promocion ? ' · ' + esc(nomPromo(a.promocion)) : ''}</p><p class="hint">Los cambia la coordinación.</p></div>`;
  openPanel(`<h2>${a.id ? 'Editar alumno' : 'Nuevo alumno'}</h2><p class="hint">El alumno ingresa con este correo. Las notas privadas y el semáforo no los ve.</p>
  ${datosBase}${asignacion}
  <label for="ft">Tema</label><input id="ft" name="tema" value="${esc(a.tema)}">
  <label for="fp">Pregunta de investigación actual</label><textarea id="fp" name="pregunta">${esc(a.pregunta)}</textarea>
  <label for="fs">Semáforo de viabilidad (privado)</label><select id="fs" name="semaforo"><option value="">Sin definir</option>${Object.entries(SEM).map(([k, v]) => `<option value="${k}" ${p.semaforo === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <label for="fo">Notas privadas</label><textarea id="fo" name="notas">${esc(p.notas)}</textarea>${acts}`, async fd => {
    const d = { codigo: fd.get('codigo').trim(), nombre: fd.get('nombre').trim() || null, tema: fd.get('tema').trim() || null, pregunta: fd.get('pregunta').trim() || null };
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    if (coord) {
      const v = leerFormAlumno();
      if (!validarFormAlumno(v)) { reactivar(); return; }
      Object.assign(d, { email: fd.get('email').trim().toLowerCase(), promocion: v.promocion, itinerario: v.a1 ? v.it : null, asignatura1: v.a1, asignatura2: v.it === 'interdisciplinario' ? v.a2 : null, cursa1: v.a1 ? v.cursa1 : null, cursa2: v.it === 'interdisciplinario' && v.a2 ? v.cursa2 : null, idioma: v.idioma, supervisor: v.doc, motivo_cambio: (fd.get('motivo') || '').trim() || null });
      if (docentes.some(x => x.email === d.email)) { toast('Ese correo es de un docente: usá el correo del alumno.'); reactivar(); return; }
    }
    let id = a.id;
    if (id) await q(sb.from('alumnos').update(d).eq('id', id));
    else id = (await q(sb.from('alumnos').insert(d).select('id').single())).id;
    await q(sb.from('alumnos_privado').upsert({ alumno_id: id, semaforo: fd.get('semaforo') || null, notas: fd.get('notas').trim() || null }));
    sel = id; closePanel(); toast('Alumno guardado'); await recargar();
  });
  if (coord) actualizarFormAlumno();
}
function leerFormAlumno() {
  const P = $('#panel'), g = n => P.querySelector(`[name="${n}"]`);
  return { it: (P.querySelector('[name=itinerario]:checked') || {}).value || 'asignatura', a1: g('asignatura1').value || null, a2: g('asignatura2').value || null,
    cursa1: g('cursa1').checked, cursa2: g('cursa2').checked, idioma: g('idioma').value || null, promocion: g('promocion').value || null,
    doc: ((P.querySelector('[name=supervisor]:checked') || {}).value || '') || null };
}
function actualizarFormAlumno() {
  if (!$('#docList') || !fA) return;
  const v = leerFormAlumno(), inter = v.it === 'interdisciplinario';
  $('#rowA2').hidden = !inter;
  const a2 = inter ? v.a2 : null, actual = fA.supervisor || null, elegido = $('#docList [name=supervisor]') ? v.doc : (fA.id ? actual : null);
  const asigIgual = v.a1 === (fA.asignatura1 || null) && a2 === (fA.asignatura2 || null);
  const filas = docentes.map(d => ({ d, e: elegible(d, v.a1, a2, fA.id, actual, asigIgual), c: cubreN(d.email, v.a1, a2) }))
    .sort((x, y) => (y.e.ok - x.e.ok) || (y.c - x.c) || String(x.d.nombre || x.d.email).localeCompare(String(y.d.nombre || y.d.email)));
  const etiqueta = f => {
    if (!f.e.ok) return `<span class="b no">${esc(f.e.motivo)}</span>`;
    const lugar = f.d.cupo == null ? '' : ` · ${f.e.n + (f.d.email === actual ? 1 : 0)} de ${f.d.cupo}`;
    if (!v.a1) return `<span class="b">${f.d.cupo == null ? 'Sin cupo cargado' : 'Cupo' + lugar}</span>`;
    return `<span class="b ok">${a2 ? (f.c === 2 ? 'Cubre las dos' : 'Cubre ' + nomAsig(docAsig[f.d.email]?.has(v.a1) ? v.a1 : a2)) : 'Cubre ' + nomAsig(v.a1)}${lugar}</span>`;
  };
  $('#docList').innerHTML = `<label class="op"><input type="radio" name="supervisor" value="" ${!elegido ? 'checked' : ''}><span>Sin docente por ahora</span></label>` +
    filas.map(f => `<label class="op ${f.e.ok ? '' : 'dis'}"><input type="radio" name="supervisor" value="${esc(f.d.email)}" ${elegido === f.d.email ? 'checked' : ''} ${f.e.ok ? '' : 'disabled'}><span>${esc(f.d.nombre || f.d.email)}</span>${etiqueta(f)}</label>`).join('');
  if (!$('#docList [name=supervisor]:checked')) $('#docList [name=supervisor][value=""]').checked = true;
  const nc = [v.a1 && !v.cursa1 ? nomAsig(v.a1) : null, a2 && !v.cursa2 ? nomAsig(a2) : null].filter(Boolean);
  $('#avCursa').hidden = !nc.length; $('#avCursa').textContent = nc.length ? `No cursa ${nc.join(' ni ')}. El IB recomienda hacer la monografía en una asignatura que se cursa.` : '';
  const rm = $('#rowMot'); if (rm) { const nv = leerFormAlumno(); rm.hidden = !(nv.doc !== (fA.supervisor || null) || nv.a1 !== (fA.asignatura1 || null) || (inter ? nv.a2 : null) !== (fA.asignatura2 || null) || (nv.a1 ? nv.it : null) !== (fA.itinerario || null) || nv.promocion !== (fA.promocion || null)); }
  for (const k of ['feA1', 'feA2', 'feIdi', 'feDoc']) { const e = $('#' + k); if (e) e.textContent = ''; }
}
function validarFormAlumno(v) {
  const inter = v.it === 'interdisciplinario', err = (id, t, foco) => { $('#' + id).textContent = t; const f = $(foco); if (f) f.focus(); return false; };
  if (inter && !v.a1) return err('feA1', 'Elegí la primera asignatura.', '#fa1');
  if (inter && !v.a2) return err('feA2', 'La monografía interdisciplinaria necesita una segunda asignatura.', '#fa2');
  if (inter && v.a1 === v.a2) return err('feA2', 'Las dos asignaturas tienen que ser distintas.', '#fa2');
  if (inter && (esTrans(v.a1) || esTrans(v.a2))) return err(esTrans(v.a1) ? 'feA1' : 'feA2', 'Sistemas Ambientales y Sociedades y Literatura y Representación Teatral solo se pueden usar en una monografía centrada en una asignatura.', esTrans(v.a1) ? '#fa1' : '#fa2');
  if (inter && v.idioma === 'otro') return err('feIdi', 'La monografía interdisciplinaria se escribe en español, francés o inglés.', '#fidi');
  if (v.doc) { const d = docentes.find(x => x.email === v.doc), a2v = inter ? v.a2 : null, e = d && elegible(d, v.a1, a2v, fA.id, fA.supervisor || null, v.a1 === (fA.asignatura1 || null) && a2v === (fA.asignatura2 || null)); if (!e || !e.ok) return err('feDoc', (d ? (d.nombre || d.email) + ': ' : '') + (e ? e.motivo : 'docente inexistente') + '.', '#docList input:checked'); }
  return true;
}
function formPlazos(p) {
  if (!p) return;
  const val = k => (plazos.find(x => x.promocion === p.codigo && x.hito === k) || {}).fecha || '', H = HITOS();
  openPanel(`<h2>Fechas límite · ${esc(p.nombre)}</h2><p class="hint">La fecha máxima para cada encuentro y cada entrega. Cuentan para el estado de cada alumno y avisan con ${U.aviso_dias} días de anticipación al docente y al alumno. Dejá vacía la que no quieras usar.</p>
  <fieldset class="bloque"><legend>Proponer fechas con el modelo del IB</legend><p class="hint">Poné el inicio y la entrega final: la página reparte los encuentros como sugiere el material de ayuda (los tres primeros en un mes, el borrador completo más de un mes antes de la entrevista final). Después ajustalas a mano.</p>
  <div class="row3"><div><label for="pzIni">Inicio</label><input id="pzIni" type="date"></div><div><label for="pzFin">Entrega final</label><input id="pzFin" type="date" value="${esc(val('final'))}"></div><div class="abajo"><button class="btn" type="button" id="pzProp">Proponer fechas</button></div></div><p class="ferr" id="fePzP" role="alert"></p></fieldset>
  ${H.map(k => `<label for="pz_${k}">${esc(nomHito(k))} · ${esc(descHito(k))}${TT[k]?.ob ? ' (obligatoria)' : ''}</label><input id="pz_${k}" type="date" name="pz_${k}" value="${esc(val(k))}">`).join('')}
  <p class="ferr" id="fePz" role="alert"></p>${acts}`, async fd => {
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    const v = H.map(k => [k, fd.get('pz_' + k) || '']), llenas = v.filter(x => x[1]);
    for (let i = 1; i < llenas.length; i++) if (llenas[i][1] < llenas[i - 1][1]) { $('#fePz').textContent = `${nomHito(llenas[i][0])} no puede ser antes que ${nomHito(llenas[i - 1][0])}.`; $('#pz_' + llenas[i][0]).focus(); reactivar(); return; }
    const borrar = v.filter(x => !x[1] && val(x[0])).map(x => x[0]);
    if (borrar.length) await q(sb.from('plazos').delete().eq('promocion', p.codigo).in('hito', borrar));
    if (llenas.length) await q(sb.from('plazos').upsert(llenas.map(([hito, fecha]) => ({ promocion: p.codigo, hito, fecha }))));
    closePanel(); toast('Fechas límite guardadas'); await recargar();
  });
  $('#pzProp').onclick = () => {
    const ini = $('#pzIni').value, fin = $('#pzFin').value, e = $('#fePzP'); e.textContent = '';
    if (!ini || !fin) { e.textContent = 'Completá el inicio y la entrega final.'; (ini ? $('#pzFin') : $('#pzIni')).focus(); return; }
    const sum = (f, d) => { const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() + d); return isoDia(x); }, dif = (b, c) => Math.round((new Date(c + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
    if (dif(ini, fin) < 120) { e.textContent = 'Entre el inicio y la entrega final tiene que haber al menos 4 meses (el modelo del IB sugiere de 4 a 7).'; $('#pzFin').focus(); return; }
    const r1 = sum(ini, 35), borr = sum(fin, -35), P = { c1: sum(ini, 7), c2: sum(ini, 21), r1, r2: sum(r1, Math.round(dif(r1, borr) / 2)), borrador: borr, c3: sum(fin, -28), final: fin, r3: sum(fin, 14) };
    for (const k of H) if (P[k] && $('#pz_' + k)) $('#pz_' + k).value = P[k];
    toast('Fechas propuestas: revisalas y tocá Guardar');
  };
}
const isoDia = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const nomMarco = c => (marcos.find(m => m.codigo === c) || {}).nombre || (c === 'G2027' || !c ? 'Guía 2027 (30 puntos)' : c);
function formUmbrales() {
  const n = (id, lab, v, min, max, suf) => `<div><label for="${id}">${lab}</label><div class="sufijo"><input id="${id}" name="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${v}" required><span>${suf}</span></div></div>`;
  openPanel(`<h2>Reglas del estado</h2><p class="hint">Cambian los colores de todos los alumnos. Los criterios se miden sobre su máximo (por ejemplo, 3 de 6 es 50 %).</p>
  <fieldset class="bloque"><legend>Criterios A a E</legend><div class="row3">${n('verde_pct', 'Al día desde', U.verde_pct, 1, 100, '%')}${n('amarillo_pct', 'Aceptable desde', U.amarillo_pct, 1, 100, '%')}${n('naranja_pct', 'En riesgo desde', U.naranja_pct, 1, 100, '%')}</div><p class="hint">Por debajo del último valor, el criterio queda en Crítico.</p></fieldset>
  <fieldset class="bloque"><legend>Fechas</legend><div class="row3">${n('aviso_dias', 'Avisar con', U.aviso_dias, 1, 30, 'días')}${n('amarillo_dias', 'Aceptable hasta', U.amarillo_dias, 0, 60, 'días de atraso')}${n('naranja_dias', 'En riesgo hasta', U.naranja_dias, 1, 120, 'días de atraso')}${n('sin_encuentro_dias', 'Aviso sin encuentros', U.sin_encuentro_dias, 7, 180, 'días')}</div><p class="hint">Más atraso que “En riesgo hasta”, o una reflexión obligatoria vencida, es Crítico. “Aviso sin encuentros”: si pasan más días que este número desde el último encuentro, el alumno pasa a Aceptable (no cuenta después de la Reflexión 3).</p></fieldset>
  <p class="ferr" id="feUm" role="alert"></p>${acts}`, async fd => {
    const g = k => Number(fd.get(k)), x = { verde_pct: g('verde_pct'), amarillo_pct: g('amarillo_pct'), naranja_pct: g('naranja_pct'), aviso_dias: g('aviso_dias'), amarillo_dias: g('amarillo_dias'), naranja_dias: g('naranja_dias'), sin_encuentro_dias: g('sin_encuentro_dias') };
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    let err = '';
    if (Object.values(x).some(v => !Number.isInteger(v))) err = 'Usá números enteros.';
    else if (!(x.verde_pct > x.amarillo_pct && x.amarillo_pct > x.naranja_pct)) err = 'Los porcentajes tienen que bajar: Al día > Aceptable > En riesgo.';
    else if (!(x.naranja_dias > x.amarillo_dias)) err = '“En riesgo hasta” tiene que ser mayor que “Aceptable hasta”.';
    if (err) { $('#feUm').textContent = err; reactivar(); return; }
    await q(sb.from('configuracion').upsert({ clave: 'umbrales_estado', valor: x }));
    closePanel(); toast('Reglas guardadas: los colores ya se recalcularon'); await recargar();
  });
}
function formTraspaso(d) {
  if (!d) return;
  const suyos = alumnos.filter(a => a.supervisor === d.email && !promoFinalizada(a.promocion));
  openPanel(`<h2>Traspasar alumnos de ${esc(d.nombre || d.email)}</h2><p class="hint">Elegí el docente nuevo de cada alumno. Solo aparecen los que supervisan su asignatura y tienen lugar, contando los traspasos de esta misma lista.</p>
  ${suyos.map(a => `<div class="trasp"><label for="tr_${esc(a.id)}"><b>${esc(a.codigo)}</b><span class="hint"> · ${esc(descAsig(a) || 'Asignatura sin definir')}</span></label><select id="tr_${esc(a.id)}" name="tr_${esc(a.id)}" data-al="${esc(a.id)}"></select></div>`).join('')}
  <label for="trNota">Nota para el docente nuevo</label><textarea id="trNota" name="nota" placeholder="Viene trabajando bien; falta la Reflexión 2 y revisar la metodología."></textarea><p class="hint">Queda en el historial del alumno y en sus notas privadas, que ve el docente nuevo.</p>
  <p class="ferr" id="feTr" role="alert"></p>${acts}`, async fd => {
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    const cambios = suyos.map(a => [a, fd.get('tr_' + a.id)]).filter(([, v]) => v && v !== d.email);
    if (!cambios.length) { $('#feTr').textContent = 'Elegí un docente nuevo para al menos un alumno.'; reactivar(); return; }
    const nota = (fd.get('nota') || '').trim(), ok = [], mal = [];
    for (const [a, dest] of cambios) {
      try {
        await q(sb.from('alumnos').update({ supervisor: dest, motivo_cambio: 'Traspaso de ' + (d.nombre || d.email) + (nota ? ': ' + nota : '') }).eq('id', a.id));
        if (nota) { const p = priv[a.id] || {}; await q(sb.from('alumnos_privado').upsert({ alumno_id: a.id, semaforo: p.semaforo || null, notas: ((p.notas ? p.notas + '\n\n' : '') + 'Nota del traspaso (' + fcorta(today()) + '): ' + nota) })); }
        ok.push(a.codigo);
      } catch (e) { mal.push(a.codigo + ' (' + msgDb(e) + ')'); }
    }
    closePanel(); toast(ok.length ? 'Traspasados: ' + ok.join(', ') + (mal.length ? '. No se pudo: ' + mal.join('; ') : '') : 'No se pudo traspasar: ' + mal.join('; ')); await recargar();
  });
  pintarTraspaso(d, suyos);
  $('#panel').addEventListener('change', function f(e) { if (!$('#feTr')) { $('#panel').removeEventListener('change', f); return; } if (e.target.dataset.al) pintarTraspaso(d, suyos); });
}
function pintarTraspaso(d, suyos) {
  const extra = {};
  for (const a of suyos) { const s = $('#tr_' + a.id); if (s && s.value && s.value !== d.email) extra[s.value] = (extra[s.value] || 0) + 1; }
  for (const a of suyos) {
    const s = $('#tr_' + a.id); if (!s) continue; const actual = s.value || d.email, a2 = a.itinerario === 'interdisciplinario' ? a.asignatura2 : null;
    s.innerHTML = `<option value="${esc(d.email)}">Sigue con ${esc(d.nombre || d.email)}</option>` + docentes.filter(x => x.email !== d.email).map(x => {
      const usados = activosDe(x.email) + (extra[x.email] || 0) - (actual === x.email ? 1 : 0), cubre = !a.asignatura1 || cubreDoc(x.email, a.asignatura1, a2), lugar = x.cupo != null && usados < x.cupo;
      const ok = cubre && lugar, motivo = !cubre ? 'no cubre la asignatura' : x.cupo == null ? 'sin cupo cargado' : 'cupo completo';
      return `<option value="${esc(x.email)}" ${ok ? '' : 'disabled'} ${actual === x.email ? 'selected' : ''}>${esc(x.nombre || x.email)}${ok ? ` · ${usados + (actual === x.email ? 1 : 0)} de ${x.cupo}` : ' · ' + motivo}</option>`;
    }).join('');
    s.value = [...s.options].some(o => o.value === actual && !o.disabled) ? actual : d.email;
  }
}

function formPromocion() {
  const anio = x => Number((String(x.nombre).match(/\d{4}/) || [0])[0]), conCrit = promos.filter(x => critPromo(x.codigo)).sort((x, y) => anio(x) - anio(y)), ult = conCrit.at(-1);
  openPanel(`<h2>Nueva promoción</h2><p class="hint">La convocatoria de exámenes en la que entregan sus monografías.</p>
  <label for="pn">Nombre</label><input id="pn" name="nombre" required placeholder="Mayo 2029" maxlength="40">
  <label for="pcc">Criterios: copiar de</label><select id="pcc" name="copia">${conCrit.map(x => `<option value="${esc(x.codigo)}" ${ult && x.codigo === ult.codigo ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}<option value="" ${ult ? '' : 'selected'}>Base: Guía 2027 (resumida)</option></select>
  <p class="hint">Después los podés modificar en Administración › Criterios.</p>${acts}`, async fd => {
    const nombre = fd.get('nombre').trim(), codigo = nombre.normalize('NFD').replace(/[^A-Za-z0-9]/g, '') || 'P' + Date.now();
    if (promos.some(x => x.codigo === codigo || x.nombre.toLowerCase() === nombre.toLowerCase())) { toast('Esa promoción ya existe.'); const b = $('#panel [type=submit]'); if (b) b.disabled = false; return; }
    await q(sb.from('promociones').insert({ codigo, nombre }));
    try { await q(sb.rpc('copiar_criterios', { p_origen: fd.get('copia') || null, p_destino: codigo })); } catch (e) { toast('Promoción agregada, pero no se pudieron copiar los criterios: ' + msgDb(e)); closePanel(); await recargar(); return; }
    closePanel(); toast('Promoción agregada con sus criterios'); await recargar();
  });
}

/* ---------- coordinación: panel ---------- */
function resumenAlumno(a) {
  const es = encDe(a.id), hechos = new Set(es.map(e => e.tipo)), ult = es[0], hc = histCrit(a.id);
  const ref = ORDEN.filter(k => TT[k].ob && hechos.has(k)).length, sinRpf = es.filter(e => TT[e.tipo]?.ob && !e.registrado_rpf).length;
  const dias = ult ? diasDesde(ult.fecha) : null, nx = ORDEN.find(k => !hechos.has(k)), sem = priv[a.id]?.semaforo || '';
  const alertas = [];
  if (!ult) alertas.push('Sin encuentros');
  else if (dias > U.sin_encuentro_dias && !hechos.has('r3')) alertas.push(dias + ' días sin encuentro');
  if (sinRpf) alertas.push(sinRpf + ' reflexión' + (sinRpf > 1 ? 'es' : '') + ' sin anotar en el formulario');
  if (sem === 'rojo') alertas.push('Semáforo en rojo');
  if (!a.pregunta) alertas.push('Sin pregunta registrada');
  if (!a.supervisor) alertas.unshift('Sin docente');
  if (!a.asignatura1) alertas.push('Asignatura sin definir');
  if (a.asignatura1 && (a.cursa1 === false || (a.itinerario === 'interdisciplinario' && a.cursa2 === false))) alertas.push('No cursa la asignatura');
  return { es, ult, dias, ref, sinRpf, nx, sem, total: hc.length ? tot(hc.at(-1).crit, critDe(a)) : null, max: totMax(critDe(a)), nRefl: reflex.filter(r => r.alumno_id === a.id).length, pi: !!props[a.id], alertas };
}
function cuentaHTML(em, propia) {
  if (cuentas === null) return '<span class="hint">–</span>';
  const c = cuentas[String(em || '').toLowerCase()];
  const est = !c ? '<span class="cta no">Sin cuenta</span>' : !c.confirmada ? '<span class="cta pend">Sin confirmar</span>' : c.debe_cambiar ? '<span class="cta pend">Clave provisoria</span>' : '<span class="cta ok">Activa</span>';
  const ult = c && c.ultimo_ingreso ? `<br><span class="hint">Último ingreso: ${esc(fcorta(c.ultimo_ingreso))}</span>` : '';
  const btn = propia ? '' : `<br><button class="btn sm" type="button" data-act="blanq" data-id="${esc(em)}" ${c ? '' : 'disabled title="Todavía no creó su cuenta"'}>Blanquear clave</button>`;
  return est + ult + btn;
}
function etiquetarTablas() {
  for (const t of document.querySelectorAll('table.tabla')) {
    const th = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim());
    for (const tr of t.querySelectorAll('tbody tr')) [...tr.children].forEach((td, i) => {
      if (th[i]) td.dataset.label = th[i];
      if (!td.querySelector(':scope > .v')) { const v = document.createElement('div'); v.className = 'v'; while (td.firstChild) v.appendChild(td.firstChild); td.appendChild(v); }
    });
  }
}
function renderPanel() {
  const EST = new Map(alumnos.map(a => [a.id, estadoAlumno(a)]));
  const kpi = (n, t, s) => `<div class="kpi"><b>${n}</b><span>${t}</span>${s ? `<small>${s}</small>` : ''}</div>`;
  const docFilas = docentes.map(d => { const n = activosDe(d.email), mis = [...(docAsig[d.email] || [])], as = alumnos.filter(a => a.supervisor === d.email);
    const est = d.cupo == null ? '<span class="cta pend">Sin cupo cargado</span>' : n >= d.cupo ? '<span class="cta mal">Completo</span>' : `<span class="cta ok">${d.cupo - n === 1 ? '1 libre' : (d.cupo - n) + ' libres'}</span>`;
    return `<tr><td><b>${esc(d.nombre || '–')}</b><br><span class="hint">${esc(d.email)}${d.coordinador ? '<br>Coordinador/a' : ''}</span></td>
    <td>${mis.length ? esc(mis.map(nomAsig).sort().join(', ')) : '<span class="alerta">Sin asignaturas</span>'}</td>
    <td class="n">${d.cupo ?? '–'}</td>
    <td class="n">${n}${d.cupo ? `<div class="barra" role="img" aria-label="${n} de ${d.cupo}"><i style="width:${Math.min(100, n / d.cupo * 100)}%"></i></div>` : ''}</td>
    <td>${est}${(() => { const r = as.filter(a => !promoFinalizada(a.promocion)).map(a => EST.get(a.id).n), n3 = r.filter(v => v === 3).length, n2 = r.filter(v => v === 2).length; return n3 || n2 ? `<br><span class="hint">${n3 ? n3 + ' crítico' + (n3 === 1 ? '' : 's') : ''}${n3 && n2 ? ' · ' : ''}${n2 ? n2 + ' en riesgo' : ''}</span>` : ''; })()}</td>
    <td style="white-space:nowrap">${cuentaHTML(d.email, d.email === email)}</td>
    <td style="white-space:nowrap"><button class="btn sm" type="button" data-act="editD" data-id="${esc(d.email)}">Editar</button> ${n ? `<button class="btn sm" type="button" data-act="traspaso" data-id="${esc(d.email)}">Traspasar alumnos</button> ` : ''}${d.email === email ? '' : `<button class="btn sm del" type="button" data-act="delD" data-id="${esc(d.email)}" ${as.length ? 'disabled title="Primero reasigná sus alumnos"' : ''}>Quitar</button>`}</td></tr>`; }).join('');
  const sinDoc = alumnos.filter(a => !a.supervisor).length, libres = docentes.reduce((t, d) => t + (d.cupo == null ? 0 : Math.max(0, d.cupo - activosDe(d.email))), 0);
  const promoFilas = promos.map(p => { const n = alumnos.filter(a => a.promocion === p.codigo).length, pz = plazos.filter(x => x.promocion === p.codigo).sort((x, y) => String(x.fecha).localeCompare(String(y.fecha))), prox = pz.find(x => diasHasta(x.fecha + 'T12:00:00') >= 0);
    return `<tr><td><b>${esc(p.nombre)}</b></td><td class="n">${n}</td><td>${pz.length ? pz.length + ' de ' + HITOS().length + (prox ? `<br><span class="hint">Próximo: ${esc(nomHito(prox.hito))}, ${esc(fcorta(prox.fecha))}</span>` : '') : '<span class="alerta">Sin fechas límite</span>'}</td><td>${(() => { const C = critPromo(p.codigo); return C ? C.length + ' criterios · ' + totMax(C) + ' puntos' : 'Los de la base'; })()}<br><button class="btn sm" type="button" data-act="critP" data-id="${esc(p.codigo)}">Ver criterios</button></td><td>${p.finalizada ? '<span class="cta no">Finalizada</span>' : '<span class="cta ok">En curso</span>'}</td><td style="white-space:nowrap"><button class="btn sm" type="button" data-act="editP" data-id="${esc(p.codigo)}">Editar</button> <button class="btn sm del" type="button" data-act="delP" data-id="${esc(p.codigo)}">Borrar</button> <button class="btn sm" type="button" data-act="plazosP" data-id="${esc(p.codigo)}">Fechas límite</button> <button class="btn sm" type="button" data-act="${p.finalizada ? 'reabP' : 'finP'}" data-id="${esc(p.codigo)}">${p.finalizada ? 'Reabrir' : 'Finalizar'}</button></td></tr>`; }).join('');
  $('#meta').textContent = `${docentes.length} docente${docentes.length === 1 ? '' : 's'} · ${alumnos.length} alumno${alumnos.length === 1 ? '' : 's'} · ${email}`;
  const TABS = [['docentes', 'Docentes'], ['alumnos', 'Alumnos'], ['promociones', 'Promociones'], ['criterios', 'Criterios'], ['reglas', 'Reglas']];
  if (!TABS.some(t => t[0] === adminTab)) adminTab = 'docentes';
  let cuerpo = '';
  if (adminTab === 'docentes') cuerpo = `<section class="card" style="margin-top:16px"><div class="top"><h3 style="margin:0">Docentes</h3><button class="btn acc" type="button" data-act="newD">+ Docente</button></div>
  <p class="hint">El cupo arranca en 1. Lo podés cambiar en “Editar”, y cada docente también desde “Mi perfil”. Cuentan los alumnos de promociones en curso.</p>
  <div class="hscroll"><table class="crit tabla"><thead><tr><th>Docente</th><th>Asignaturas</th><th>Cupo</th><th>Asignados</th><th>Estado</th><th>Cuenta</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>${docFilas}</tbody></table></div>
  <p class="hint">Para que un docente ingrese: agregalo acá con su nombre y apellido, sus asignaturas y su cupo, y pedile que abra la página y toque “Crear cuenta” con ese mismo correo.</p>
  <p class="hint"><b>Cuenta:</b> “Sin cuenta” = todavía no tocó “Crear cuenta”. “Sin confirmar” = no abrió el correo de confirmación (blanquear la clave también confirma la cuenta). “Clave provisoria” = le blanqueaste la clave y todavía no eligió una nueva.</p></section>`;
  else if (adminTab === 'alumnos') cuerpo = alumnosAdminHTML();
  else if (adminTab === 'criterios') cuerpo = criteriosAdminHTML();
  else if (adminTab === 'promociones') cuerpo = `<section class="card" style="margin-top:16px"><div class="top"><h3 style="margin:0">Promociones</h3><button class="btn" type="button" data-act="newP">+ Promoción</button></div>
  <p class="hint">Al finalizar una promoción, sus alumnos dejan de ocupar lugar en el cupo de sus docentes. Los registros se conservan.</p>
  ${promos.length ? `<div class="hscroll"><table class="crit tabla"><thead><tr><th>Promoción</th><th>Alumnos</th><th>Fechas límite</th><th>Criterios</th><th>Estado</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>${promoFilas}</tbody></table></div>` : ''}</section>`;
  else cuerpo = reglasHTML();
  $('#app').innerHTML = `<div class="solo wide">
  <section class="card"><h2 style="font-size:28px">Administración</h2><p class="hint">Docentes, alumnos, promociones, criterios y reglas. Para ver cómo van los alumnos, andá a “Reportes”.</p>
  <div class="kpis">${kpi(docentes.length, 'docentes')}${kpi(alumnos.length, 'alumnos')}${kpi(sinDoc, 'alumnos sin docente')}${kpi(libres, 'lugares libres', 'suma del cupo de los docentes')}</div>
  ${pendientesHTML()}</section>
  <div class="tabs adm" id="admTabs" role="group" aria-label="Secciones de Administración">${TABS.map(([k, t]) => `<button type="button" data-atab="${k}" class="${adminTab === k ? 'on' : ''}" aria-pressed="${adminTab === k}">${t}</button>`).join('')}</div>
  ${cuerpo}</div>`;
  etiquetarTablas();
}

/* ---------- administración: pendientes ---------- */
const esPrueba = a => /\.prueba@example\.com$/.test(a.email || '');
function pendientesHTML() {
  const P = [], pl = (n, s, p) => n + ' ' + (n === 1 ? s : p);
  const sinAsigD = docentes.filter(d => !(docAsig[d.email] || new Set()).size && !d.coordinador);
  if (sinAsigD.length) P.push([pl(sinAsigD.length, 'docente sin asignaturas', 'docentes sin asignaturas') + ': ' + sinAsigD.map(d => d.nombre || d.email).join(', '), 'docentes']);
  const reales = alumnos.filter(a => !esPrueba(a));
  const sd = reales.filter(a => !a.supervisor); if (sd.length) P.push([pl(sd.length, 'alumno sin docente', 'alumnos sin docente'), 'alumnos']);
  const sa = reales.filter(a => !a.asignatura1); if (sa.length) P.push([pl(sa.length, 'alumno sin asignatura', 'alumnos sin asignatura'), 'alumnos']);
  const sp = reales.filter(a => !a.promocion); if (sp.length) P.push([pl(sp.length, 'alumno sin promoción', 'alumnos sin promoción'), 'alumnos']);
  const pf = promos.filter(p => !p.finalizada && !plazos.some(x => x.promocion === p.codigo)); if (pf.length) P.push([pf.map(p => p.nombre).join(', ') + ' sin fechas límite', 'promociones']);
  const nPrueba = alumnos.filter(esPrueba).length, dPrueba = docentes.some(d => d.email === 'docente.prueba@example.com');
  const prueba = nPrueba || dPrueba ? `<li><span>Hay datos de prueba: ${pl(nPrueba, 'alumno', 'alumnos')}${dPrueba ? ' y el “Docente de prueba”' : ''}.</span><button class="btn sm del" type="button" data-act="borrarPrueba">Borrar datos de prueba</button></li>` : '';
  if (!P.length && !prueba) return '<p class="okmsg" style="margin-top:14px">Todo configurado: no hay pendientes.</p>';
  return `<div class="pend"><h3>Pendientes</h3><ul>${P.map(([t, k]) => `<li><span>${esc(t)}</span><button class="btn sm" type="button" data-atab="${k}">Resolver</button></li>`).join('')}${prueba}</ul></div>`;
}

/* ---------- administración: alumnos ---------- */
const ESTADOS_IB = { sin_empezar: 'Sin empezar', en_curso: 'En curso', listo: 'Listo para enviar', enviado: 'Enviado' };
const cargaDe = id => (cargas.find(x => x.alumno_id === id) || {}).estado || 'sin_empezar';
const chipIB = e => `<span class="cta ${e === 'enviado' ? 'ok' : e === 'listo' ? 'pend' : 'no'}">${esc(ESTADOS_IB[e])}</span>`;
function alumnosAdminHTML() {
  for (const id of [...selA]) if (!alumnos.some(a => a.id === id)) selA.delete(id);
  const L = alumnos.slice().sort((x, y) => String(x.codigo).localeCompare(String(y.codigo)));
  const filas = L.map(a => `<tr><td><input type="checkbox" class="selA" data-id="${esc(a.id)}" ${selA.has(a.id) ? 'checked' : ''} aria-label="Marcar a ${esc(a.codigo)}"></td>
    <td><button type="button" class="link" data-abrir="${esc(a.id)}"><b>${esc(a.codigo)}</b></button><br><span class="hint">${esc(a.email)}</span></td>
    <td>${a.supervisor ? esc(nomDoc(a.supervisor)) : '<span class="alerta">Sin docente</span>'}</td>
    <td>${a.asignatura1 ? esc(descAsig(a)) : '<span class="alerta">Sin definir</span>'}</td>
    <td>${a.promocion ? esc(nomPromo(a.promocion)) : '<span class="alerta">Sin promoción</span>'}</td>
    <td>${chipIB(cargaDe(a.id))}</td>
    <td style="white-space:nowrap">${cuentaHTML(a.email, false)}</td>
    <td style="white-space:nowrap"><button class="btn sm" type="button" data-act="editA" data-id="${esc(a.id)}">Editar</button> <button class="btn sm del" type="button" data-act="delA" data-id="${esc(a.id)}">Borrar</button></td></tr>`).join('');
  return `<section class="card" style="margin-top:16px"><div class="top"><h3 style="margin:0">Alumnos</h3><div class="acts"><button class="btn acc" type="button" data-act="newA">+ Alumno</button><button class="btn" type="button" data-act="cargaVarios">Cargar varios</button></div></div>
  <p class="hint">Marcá alumnos para asignarles un docente juntos: el botón “Asignar docente a los marcados” queda siempre visible abajo. “Carga en el IB” lo actualiza el docente en la ficha del alumno.</p>
  ${L.length ? `<div class="hscroll"><table class="crit tabla"><thead><tr><th><span class="sr">Marcar</span></th><th>Alumno</th><th>Docente</th><th>Asignatura</th><th>Promoción</th><th>Carga en el IB</th><th>Cuenta</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>${filas}</tbody></table></div>` : '<p class="hint">Todavía no hay alumnos. Usá “+ Alumno” o “Cargar varios”.</p>'}
  <div class="bloquebar saveBar"><button class="btn sm" type="button" data-act="selTodos">${L.length && L.every(a => selA.has(a.id)) ? 'Desmarcar todos' : 'Marcar todos'}</button><span class="hint" id="nSel" role="status">${selA.size ? selA.size + ' marcado' + (selA.size === 1 ? '' : 's') : 'Ninguno marcado'}</span><button class="btn sm pri" type="button" data-act="asigBloque" id="bAsigB" ${selA.size ? '' : 'disabled'}>Asignar docente a los marcados</button></div></section>`;
}
document.addEventListener('change', e => {
  const c = e.target.closest && e.target.closest('.selA');
  if (c) { c.checked ? selA.add(c.dataset.id) : selA.delete(c.dataset.id); const n = $('#nSel'), bb = $('#bAsigB'); if (n) n.textContent = selA.size ? selA.size + ' marcado' + (selA.size === 1 ? '' : 's') : 'Ninguno marcado'; if (bb) bb.disabled = !selA.size; return; }
  const ib = e.target.closest && e.target.closest('.cargaIB');
  if (ib) { (async () => { try { await q(sb.from('carga_ib').upsert({ alumno_id: ib.dataset.id, estado: ib.value })); toast('Carga en el IB: ' + ESTADOS_IB[ib.value]); await recargar(); } catch (er) { toast(msgDb(er)); } })(); }
});

function formEditPromo(p) {
  if (!p) return;
  openPanel(`<h2>Editar promoción</h2><label for="epn">Nombre</label><input id="epn" name="nombre" required maxlength="40" value="${esc(p.nombre)}"><p class="hint">Cambia el nombre que se ve en toda la página. Los alumnos, fechas y criterios de la promoción no cambian.</p>${acts}`, async fd => {
    const nombre = fd.get('nombre').trim();
    if (promos.some(x => x.codigo !== p.codigo && x.nombre.toLowerCase() === nombre.toLowerCase())) { toast('Ya hay una promoción con ese nombre.'); const b = $('#panel [type=submit]'); if (b) b.disabled = false; return; }
    await q(sb.from('promociones').update({ nombre }).eq('codigo', p.codigo)); closePanel(); toast('Promoción actualizada'); await recargar();
  });
}

/* ---------- cargar varios alumnos ---------- */
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function leerLista(txt) {
  const filas = String(txt || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const out = [], vistos = new Set(), extra = {};
  for (const [i, l] of filas.entries()) {
    const c = (l.includes('\t') ? l.split('\t') : l.includes(';') ? l.split(';') : l.split(',')).map(x => x.trim());
    if (i === 0 && /correo|mail/i.test(c[0])) continue;
    const [em0, cod, asi, pro, doc] = c, em = (em0 || '').toLowerCase(), err = [];
    const r = { n: i + 1, email: em, codigo: cod || '', err };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) err.push('correo no válido');
    else if (vistos.has(em)) err.push('correo repetido en la lista');
    else if (alumnos.some(a => a.email === em)) err.push('ya está cargado');
    else if (docentes.some(d => d.email === em)) err.push('es el correo de un docente');
    vistos.add(em);
    if (!r.codigo) err.push('falta el código');
    if (asi) { const x = asigs.find(a => norm(a.codigo) === norm(asi) || norm(a.nombre) === norm(asi) || norm(a.nombre_es) === norm(asi)); if (x) r.asignatura1 = x.codigo; else err.push(`no conozco la asignatura “${asi}”`); }
    if (pro) { const x = promos.find(p => norm(p.nombre) === norm(pro) || norm(p.codigo) === norm(pro)); if (!x) err.push(`no conozco la promoción “${pro}”`); else if (x.finalizada) err.push('la promoción está finalizada'); else r.promocion = x.codigo; }
    if (doc) {
      const d = docentes.find(x => norm(x.email) === norm(doc) || norm(x.nombre) === norm(doc));
      if (!d) err.push(`no conozco al docente “${doc}”`);
      else if (!r.asignatura1) err.push('para asignar docente, poné la asignatura');
      else if (!cubreDoc(d.email, r.asignatura1, null)) err.push(`${d.nombre || d.email} no supervisa ${nomAsig(r.asignatura1)}`);
      else if (d.cupo == null || activosDe(d.email) + (extra[d.email] || 0) >= d.cupo) err.push(`${d.nombre || d.email} no tiene lugar en su cupo`);
      else { r.supervisor = d.email; if (!err.length) extra[d.email] = (extra[d.email] || 0) + 1; }
    }
    out.push(r);
  }
  return out;
}
function formCargaVarios() {
  openPanel(`<h2>Cargar varios alumnos</h2><p class="hint">Pegá una fila por alumno, con las columnas separadas por tabulación (copiando desde una planilla), punto y coma o coma:</p>
  <p class="cod">correo; código; asignatura; promoción; docente</p>
  <p class="hint">Solo el correo y el código son obligatorios. La asignatura y la promoción van por nombre (“Informática”, “Mayo 2027”); el docente, por correo o nombre. Se cargan como monografía centrada en una asignatura que el alumno cursa; si es interdisciplinaria, editala después.</p>
  <label for="cvT">Lista de alumnos</label><textarea id="cvT" name="t" rows="8" required placeholder="rocio@dover.edu.ar; Alumno 01; Informática; Mayo 2027; p.castilla@dover.edu.ar"></textarea>
  <button class="btn" type="button" id="cvRev">Revisar la lista</button><div id="cvPrev" role="status"></div>
  <div class="pact"><button class="btn" type="button" data-act="close">Cancelar</button><button class="btn pri" type="submit">Guardar los que están bien</button></div>`, async fd => {
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    const R = leerLista(fd.get('t')), ok = R.filter(r => !r.err.length);
    if (!ok.length) { pintarLista(R); reactivar(); return; }
    const bien = [], mal = [];
    for (const r of ok) {
      try { await q(sb.from('alumnos').insert({ email: r.email, codigo: r.codigo, promocion: r.promocion || null, itinerario: r.asignatura1 ? 'asignatura' : null, asignatura1: r.asignatura1 || null, cursa1: r.asignatura1 ? true : null, supervisor: r.supervisor || null })); bien.push(r.codigo); }
      catch (e) { mal.push(r.codigo + ': ' + msgDb(e)); }
    }
    closePanel(); toast(`Cargados: ${bien.length}${R.length - ok.length ? ` · con errores, sin cargar: ${R.length - ok.length}` : ''}${mal.length ? ' · No se pudo: ' + mal.join('; ') : ''}`); adminTab = 'alumnos'; await recargar();
  });
  $('#cvRev').onclick = () => pintarLista(leerLista($('#cvT').value));
}
function pintarLista(R) {
  const ok = R.filter(r => !r.err.length).length;
  $('#cvPrev').innerHTML = R.length ? `<p class="${ok === R.length ? 'okmsg' : 'aviso'}" style="margin-top:12px">${ok} de ${R.length} fila${R.length === 1 ? '' : 's'} lista${ok === 1 ? '' : 's'} para guardar.${ok < R.length ? ' Corregí las marcadas o guardá solo las que están bien.' : ''}</p>
  <ul class="cvlist">${R.map(r => `<li class="${r.err.length ? 'mal' : 'ok'}"><b>Fila ${r.n}</b> ${esc(r.codigo || r.email || '(vacía)')}${r.err.length ? ': ' + esc(r.err.join('; ')) : ` · ${esc(r.asignatura1 ? nomAsig(r.asignatura1) : 'sin asignatura')} · ${esc(r.promocion ? nomPromo(r.promocion) : 'sin promoción')} · ${esc(r.supervisor ? nomDoc(r.supervisor) : 'sin docente')}`}</li>`).join('')}</ul>` : '<p class="aviso">La lista está vacía.</p>';
}

/* ---------- asignar docente a varios ---------- */
function formAsignarBloque() {
  const L = alumnos.filter(a => selA.has(a.id)); if (!L.length) return;
  const opts = docentes.map(d => {
    const nuevos = L.filter(a => a.supervisor !== d.email && !promoFinalizada(a.promocion)).length;
    const noCubre = L.filter(a => a.asignatura1 && !cubreDoc(d.email, a.asignatura1, a.itinerario === 'interdisciplinario' ? a.asignatura2 : null));
    const lugar = d.cupo != null && activosDe(d.email) + nuevos <= d.cupo;
    const ok = !noCubre.length && lugar, motivo = noCubre.length ? 'no supervisa la asignatura de ' + noCubre.map(a => a.codigo).join(', ') : d.cupo == null ? 'sin cupo cargado' : `cupo: ${activosDe(d.email)} de ${d.cupo}, faltan ${activosDe(d.email) + nuevos - d.cupo} lugar${activosDe(d.email) + nuevos - d.cupo === 1 ? '' : 'es'}`;
    return `<label class="chk opt-doc ${ok ? '' : 'no'}"><input type="radio" name="doc" value="${esc(d.email)}" required ${ok ? '' : 'disabled'}> <span><b>${esc(d.nombre || d.email)}</b><span class="hint"> · ${ok ? `${activosDe(d.email)} de ${d.cupo} → ${activosDe(d.email) + nuevos} de ${d.cupo}` : esc(motivo)}</span></span></label>`;
  }).join('');
  openPanel(`<h2>Asignar docente a ${L.length} alumno${L.length === 1 ? '' : 's'}</h2><p class="hint">${esc(L.map(a => a.codigo).join(', '))}</p>
  <fieldset class="bloque"><legend>Docente</legend><p class="hint">Solo se puede elegir un docente que supervise las asignaturas de todos y tenga lugar para todos.</p>${opts}</fieldset>
  <label for="abM">Motivo (opcional)</label><input id="abM" name="m" placeholder="Asignación inicial">${acts}`, async fd => {
    const dest = fd.get('doc'), m = (fd.get('m') || '').trim() || 'Asignación en bloque', bien = [], mal = [];
    for (const a of L) { if (a.supervisor === dest) { bien.push(a.codigo); continue; } try { await q(sb.from('alumnos').update({ supervisor: dest, motivo_cambio: m }).eq('id', a.id)); bien.push(a.codigo); } catch (e) { mal.push(a.codigo + ' (' + msgDb(e) + ')'); } }
    selA.clear(); closePanel(); toast(`Asignados a ${nomDoc(dest)}: ${bien.length}${mal.length ? '. No se pudo: ' + mal.join('; ') : ''}`); await recargar();
  });
}

/* ---------- exportar planilla ---------- */
async function exportarPlanilla() {
  const EST = new Map(alumnos.map(a => [a.id, estadoAlumno(a)]));
  const ent = (a, k) => { const x = entDe(a.id, k) || {}; return x.entregado ? 'Entregado ' + x.entregado : x.prorroga ? 'Prórroga hasta ' + x.prorroga : 'Pendiente'; };
  const filas = alumnos.slice().sort((x, y) => String(x.codigo).localeCompare(String(y.codigo))).map(a => {
    const r = resumenAlumno(a), e = EST.get(a.id), p = prevUlt(a.id), es = encDe(a.id);
    return { 'Alumno': a.codigo, 'Nombre': a.nombre || '', 'Correo': a.email, 'Docente': a.supervisor ? nomDoc(a.supervisor) : '', 'Asignatura': descAsig(a) || '', 'Promoción': a.promocion ? nomPromo(a.promocion) : '',
      'Estado': e.t, 'Motivo del estado': e.motivos.join(' · '), 'Calificación prevista': p ? p.letra : '', 'Fecha de la prevista': p ? String(p.creado).slice(0, 10) : '',
      'Reflexiones realizadas': r.ref + '/3', 'Reflexiones anotadas en el EE/RPF': es.filter(x => TT[x.tipo]?.ob && x.registrado_rpf).length + '/3',
      'Borrador completo': ent(a, 'borrador'), 'Entrega final': ent(a, 'final'), 'Carga en el IB': ESTADOS_IB[cargaDe(a.id)],
      'Último encuentro': es[0] ? es[0].fecha : '', 'Criterios (última estimación)': r.total === null ? '' : r.total + '/' + r.max };
  });
  const nombre = 'monografias-' + today();
  try {
    const X = await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');
    if (LANG === 'en') filas.forEach((f, i) => { filas[i] = Object.fromEntries(Object.entries(f).map(([k, v]) => [tr(k), typeof v === 'string' ? tr(v) : v])); });
    const ws = X.utils.json_to_sheet(filas); ws['!cols'] = Object.keys(filas[0] || { a: 1 }).map(k => ({ wch: Math.min(40, Math.max(12, k.length + 2)) }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Monografías'); X.writeFile(wb, nombre + '.xlsx');
    toast('Planilla descargada');
  } catch (e) {
    try {
      const cols = Object.keys(filas[0] || {}), csv = '﻿' + [cols, ...filas.map(f => cols.map(c => f[c]))].map(l => l.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), l = document.createElement('a'); l.href = u; l.download = nombre + '.csv'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
      toast('Planilla descargada en formato CSV (se abre con Excel)');
    } catch (e2) { toast('No se pudo descargar la planilla en este navegador.'); }
  }
}

function reglasHTML() {
  return `<section class="card" style="margin-top:16px"><div class="top"><h3 style="margin:0">Reglas del estado</h3><button class="btn" type="button" data-act="umbrales">Ajustar</button></div>
  <ul class="reglas"><li><span class="est verde"><span class="pt" aria-hidden="true"></span>Al día</span> criterios al ${U.verde_pct} % o más y todo a tiempo</li>
  <li><span class="est amarillo"><span class="pt" aria-hidden="true"></span>Aceptable</span> algún criterio desde ${U.amarillo_pct} %, un encuentro o plazo en los próximos ${U.aviso_dias} días, hasta ${U.amarillo_dias} días de atraso en un plazo, o más de ${U.sin_encuentro_dias} días sin encuentros</li>
  <li><span class="est naranja"><span class="pt" aria-hidden="true"></span>En riesgo</span> algún criterio desde ${U.naranja_pct} %, un encuentro vencido sin registrar, hasta ${U.naranja_dias} días de atraso, o calificación prevista D</li>
  <li><span class="est rojo"><span class="pt" aria-hidden="true"></span>Crítico</span> algún criterio por debajo del ${U.naranja_pct} %, más de ${U.naranja_dias} días de atraso, una reflexión obligatoria vencida, sin estimación después de la Reflexión 1, una prórroga de entrega, o calificación prevista E</li></ul></section>`;
}
const plural = (n, s, p) => n + ' ' + (n === 1 ? s : (p || s + 's'));
function renderReportes() {
  const base = filtroPanel === 'todos' ? alumnos : filtroPanel === 'sin' ? alumnos.filter(a => !a.supervisor) : alumnos.filter(a => a.supervisor === filtroPanel);
  const EST = new Map(alumnos.map(a => [a.id, estadoAlumno(a)]));
  const lista = filtroEstado === 'todos' ? base : base.filter(a => EST.get(a.id).c === filtroEstado);
  const R = lista.map(a => [a, resumenAlumno(a)]);
  const cuenta = c => base.filter(a => EST.get(a.id).c === c).length;
  const resumenEst = `<div class="estados" role="group" aria-label="Filtrar por estado"><button type="button" class="${filtroEstado === 'todos' ? 'on' : ''}" data-fest="todos" aria-pressed="${filtroEstado === 'todos'}">Todos <b>${base.length}</b></button>${[...NIVELES].reverse().map(nv => `<button type="button" class="${filtroEstado === nv.c ? 'on' : ''}" data-fest="${nv.c}" aria-pressed="${filtroEstado === nv.c}"><span class="est-dot ${nv.c}" aria-hidden="true"></span>${nv.t} <b>${cuenta(nv.c)}</b></button>`).join('')}</div>`;
  const refHechas = R.reduce((s, [, r]) => s + r.ref, 0), conAlerta = R.filter(([, r]) => r.alertas.length).length, rojos = R.filter(([, r]) => r.sem === 'rojo').length;
  const min = R.reduce((s, [, r]) => s + r.es.reduce((t, e) => t + (Number(e.duracion_min) || 0), 0), 0);
  $('#meta').textContent = `${docentes.length} docente${docentes.length === 1 ? '' : 's'} · ${alumnos.length} alumno${alumnos.length === 1 ? '' : 's'} · ${email}`;
  const kpi = (n, t, s) => `<div class="kpi"><b>${n}</b><span>${t}</span>${s ? `<small>${s}</small>` : ''}</div>`;
  const filas = R.sort((x, y) => EST.get(y[0].id).n - EST.get(x[0].id).n || y[1].alertas.length - x[1].alertas.length || String(x[0].codigo).localeCompare(String(y[0].codigo))).map(([a, r]) => `<tr class="fila-${EST.get(a.id).c}">
    <td>${badgeEstado(EST.get(a.id), true)}${EST.get(a.id).motivos.length ? '<br><span class="hint">' + esc(EST.get(a.id).motivos.join(' · ')) + '</span>' : ''}</td>
    <td><button type="button" class="link" data-abrir="${esc(a.id)}"><b>${esc(a.codigo)}</b></button>${a.nombre && a.nombre !== a.codigo ? '<br><span class="hint">' + esc(a.nombre) + '</span>' : ''}${a.promocion ? '<br><span class="hint">' + esc(nomPromo(a.promocion)) + '</span>' : ''}</td>
    <td>${a.asignatura1 ? esc(descAsig(a)) : '–'}</td>
    <td>${a.supervisor ? esc(nomDoc(a.supervisor)) : '–'}</td>
    <td><span class="dot ${esc(r.sem)}"></span> ${esc(SEM[r.sem] || '–')}</td>
    <td class="n">${r.ref}/3</td>
    <td>${r.ult ? esc(fcorta(r.ult.fecha)) + '<br><span class="hint">hace ' + r.dias + ' día' + (r.dias === 1 ? '' : 's') + '</span>' : '–'}</td>
    <td>${(() => { const p = agDe(a.id).find(x => x.estado === 'programado'); return p ? esc(tituloAg(p)) + '<br><span class="hint">' + (vencidoAg(p) ? 'pasó la fecha sin registrar' : esc(fcorta(isoLocal(p.inicio).f)) + ' · ' + esc(fHora(p.inicio))) + '</span>' : r.nx ? esc(TT[r.nx].t) + '<br><span class="hint">sin agendar</span>' : 'Completo'; })()}</td>
    <td class="n">${r.total === null ? '–' : r.total + '/' + r.max}</td>
    <td>${(() => { const u = prevUlt(a.id); return u ? `<span class="letra sm l${u.letra}">${u.letra}</span>` : '–'; })()}</td>
    <td>${chipIB(cargaDe(a.id))}</td>
    <td class="n">${r.nRefl}</td>
    <td>${r.pi ? '✓' : '–'}</td>
    <td>${r.alertas.length ? r.alertas.map(x => `<span class="alerta">${esc(x)}</span>`).join(' ') : '<span class="hint">Al día</span>'}</td></tr>`).join('');
  const dist = ['A', 'B', 'C', 'D', 'E'].map(l => [l, lista.filter(a => (prevUlt(a.id) || {}).letra === l).length]), sinPrev = lista.filter(a => !prevUlt(a.id)).length;

  // Monografías por asignatura, con sus docentes
  const asigDe = a => [a.asignatura1, a.itinerario === 'interdisciplinario' ? a.asignatura2 : null].filter(Boolean);
  const porAsig = {}; for (const a of alumnos) for (const c of asigDe(a)) (porAsig[c] = porAsig[c] || []).push(a);
  const sinAsig = alumnos.filter(a => !a.asignatura1);
  const asigCards = Object.entries(porAsig).sort((x, y) => y[1].length - x[1].length || nomAsig(x[0]).localeCompare(nomAsig(y[0]))).map(([c, als]) => {
    const emails = [...new Set([...docentes.filter(d => docAsig[d.email]?.has(c)).map(d => d.email), ...als.map(a => a.supervisor).filter(Boolean)])];
    const filasD = emails.map(em => [em, als.filter(a => a.supervisor === em).length]).sort((x, y) => y[1] - x[1] || nomDoc(x[0]).localeCompare(nomDoc(y[0])));
    const sinD = als.filter(a => !a.supervisor).length;
    return `<article class="asigrep"><header><h4>${esc(nomAsig(c))}</h4><b>${plural(als.length, 'monografía')}</b></header>
    ${filasD.length ? `<ul>${filasD.map(([em, n]) => `<li><span>${esc(nomDoc(em))}</span><span class="${n ? '' : 'hint'}">${n ? plural(n, 'alumno') : 'sin alumnos de esta asignatura'}</span></li>`).join('')}</ul>` : '<p class="alerta">Ningún docente la cubre</p>'}
    ${sinD ? `<p class="alerta">${plural(sinD, 'alumno')} sin docente</p>` : ''}</article>`;
  }).join('') + (sinAsig.length ? `<article class="asigrep"><header><h4>Sin asignatura</h4><b>${plural(sinAsig.length, 'monografía')}</b></header><p class="hint">Falta definirla: ${esc(sinAsig.map(a => a.codigo).join(', '))}</p></article>` : '');

  // Docentes y sus alumnos
  const docCards = docentes.slice().sort((x, y) => nomDoc(x.email).localeCompare(nomDoc(y.email))).map(d => {
    const as = alumnos.filter(a => a.supervisor === d.email).sort((x, y) => EST.get(y.id).n - EST.get(x.id).n || String(x.codigo).localeCompare(String(y.codigo)));
    const n = activosDe(d.email), mis = [...(docAsig[d.email] || [])].map(nomAsig).sort();
    return `<article class="docrep"><header><div><h4>${esc(d.nombre || d.email)}</h4><p class="hint">${esc(mis.join(', ') || 'Sin asignaturas')}</p></div><span class="${d.cupo == null ? 'cta pend' : n >= d.cupo ? 'cta mal' : 'cta ok'}">${d.cupo == null ? 'Sin cupo cargado' : n + ' de ' + d.cupo}</span></header>
    ${as.length ? `<ul class="mis">${as.map(a => { const e = EST.get(a.id); return `<li><button type="button" data-abrir="${esc(a.id)}"><span class="est-dot ${e.c}" aria-hidden="true"></span><b>${esc(a.codigo)}</b>${(() => { const u = prevUlt(a.id); return u ? `<span class="letra sm l${u.letra}" title="Calificación prevista">${u.letra}</span><span class="sr">, calificación prevista ${u.letra}</span>` : ''; })()}<span class="hint">${esc(descAsig(a) || 'Asignatura sin definir')}${a.promocion ? ' · ' + esc(nomPromo(a.promocion)) : ''}${promoFinalizada(a.promocion) ? ' (finalizada)' : ''}</span><span class="sr">, estado: ${esc(e.t)}</span></button></li>`; }).join('')}</ul>` : '<p class="hint">Todavía no tiene alumnos asignados.</p>'}</article>`;
  }).join('');
  const sinDocente = alumnos.filter(a => !a.supervisor);

  $('#app').innerHTML = `<div class="solo wide">
  <section class="card"><div class="top"><h2 style="font-size:28px;margin:0">Reportes</h2><button class="btn" type="button" data-act="exportar">Descargar planilla</button></div><p class="hint">Cómo van las monografías. Tocá el nombre de un alumno para abrir su registro. La planilla trae todos los alumnos, en Excel.</p>
  <label for="fPanel">Docente</label><select id="fPanel" style="max-width:380px"><option value="todos">Todos los docentes</option><option value="sin" ${filtroPanel === 'sin' ? 'selected' : ''}>Alumnos sin docente</option>${docentes.map(d => `<option value="${esc(d.email)}" ${filtroPanel === d.email ? 'selected' : ''}>${esc(d.nombre || d.email)}</option>`).join('')}</select>
  <div class="kpis">${kpi(lista.length, 'alumnos')}${kpi(refHechas + '/' + lista.length * 3, 'reflexiones obligatorias realizadas')}${kpi(conAlerta, 'alumnos con alertas', 'ordenados primero en la tabla')}${kpi(rojos, 'en semáforo rojo')}${kpi(hm(min), 'de supervisión', lista.length ? 'promedio ' + hm(min / lista.length) + ' por alumno' : '')}</div>
  <h3 style="margin:18px 0 4px">Calificaciones previstas</h3><div class="dist" role="list">${dist.map(([l, n]) => `<div role="listitem"><span class="letra l${l}" aria-hidden="true">${l}</span><span><b>${n}</b> <span class="hint">${l}</span></span></div>`).join('')}<div role="listitem"><span><b>${sinPrev}</b> <span class="hint">sin cargar</span></span></div></div>
  <h3 style="margin:18px 0 4px">Carga en el sistema del IB</h3><div class="dist" role="list">${Object.entries(ESTADOS_IB).map(([k, t]) => `<div role="listitem"><span><b>${lista.filter(a => cargaDe(a.id) === k).length}</b> <span class="hint">${t}</span></span></div>`).join('')}</div></section>
  <section class="card" style="margin-top:16px"><h3 style="margin:0 0 4px">Alumnos por estado</h3><p class="hint">El estado toma lo peor entre las fechas límite, la agenda, los encuentros obligatorios y los criterios A a E (E cuenta recién después de la Reflexión 3). Tocá un color para filtrar.</p>${resumenEst}
  ${R.length ? `<div class="hscroll" style="margin-top:12px"><table class="crit tabla"><thead><tr><th>Estado</th><th>Alumno</th><th>Asignatura</th><th>Docente</th><th>Semáforo</th><th>Reflexiones</th><th>Último encuentro</th><th>Próximo</th><th>Criterios</th><th>Prevista</th><th>Carga IB</th><th>Entradas de reflexión</th><th>Propuesta</th><th>Alertas</th></tr></thead><tbody>${filas}</tbody></table></div>` : '<p class="hint">No hay alumnos con este filtro.</p>'}
  <p class="hint">“Criterios” es la última estimación orientativa del docente, sobre el total de los criterios de su promoción. “Prevista” es la calificación prevista A–E que cargó el docente. “Reflexiones” son las tres sesiones obligatorias del formulario.</p></section>
  <section class="card" style="margin-top:16px"><h3 style="margin:0 0 4px">Docentes y sus alumnos</h3><p class="hint">Cada docente con los alumnos que tiene asignados, del más complicado al más tranquilo. El número es lugares ocupados de su cupo (sin contar promociones finalizadas).</p>
  ${sinDocente.length ? `<p class="aviso">${plural(sinDocente.length, 'alumno')} sin docente: ${esc(sinDocente.map(a => a.codigo).join(', '))}. Asignalos desde “Registro de alumnos”.</p>` : ''}
  <div class="repgrid">${docCards || '<p class="hint">Todavía no hay docentes cargados.</p>'}</div></section>
  <section class="card" style="margin-top:16px"><h3 style="margin:0 0 4px">Monografías por asignatura</h3><p class="hint">Cada asignatura con los docentes que la supervisan y cuántos alumnos tiene cada uno en ella. Las interdisciplinarias cuentan en sus dos asignaturas.</p>
  ${asigCards ? `<div class="repgrid">${asigCards}</div>` : '<p class="hint">Todavía no hay asignaturas cargadas en los alumnos.</p>'}</section></div>`;
  etiquetarTablas();
}
function claveProvisoria() {
  const L = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint32Array(10); crypto.getRandomValues(r);
  return Array.from(r, x => L[x % L.length]).join('');
}
function blanquear(em) {
  const quien = docentes.find(d => d.email === em)?.nombre || alumnos.find(a => a.email === em)?.codigo || em;
  $('#dlgYes').textContent = 'Blanquear';
  confirmar(`¿Blanquear la clave de ${quien} (${em})? Su clave actual deja de funcionar y se cierran sus sesiones abiertas. Vas a recibir una clave provisoria para pasarle.`, async () => {
    const clave = claveProvisoria(), r = await q(sb.rpc('blanquear_clave', { p_email: em, p_clave: clave }));
    if (r === 'sin_cuenta') { toast(quien + ' todavía no creó su cuenta. Pedile que toque “Crear cuenta” con ' + em + '.'); return; }
    openPanel(`<h2>Clave provisoria</h2><p class="hint">Para ${esc(quien)} · ${esc(em)}</p>
    <div class="clave" id="claveProv">${esc(clave)}</div>
    <div class="acts"><button class="btn" type="button" id="claveCopy">Copiar clave</button><button class="btn" type="button" id="claveMsg">Copiar mensaje para enviar</button></div>
    <ol class="pasos"><li>Pasale esta clave por un medio privado (en persona o por mensaje directo).</li><li>Ingresa a la página con su correo y esta clave.</li><li>La página le pide elegir una contraseña nueva. La provisoria deja de servir.</li></ol>
    <p class="hint">Esta clave no se guarda en ningún lado: copiala antes de cerrar. Si la perdés, blanqueala de nuevo.</p>
    <div class="pact"><button class="btn pri" type="button" data-act="close">Listo</button></div>`, null);
    const copiar = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch (e) { toast('No se pudo copiar: seleccioná la clave y copiala a mano.'); } };
    $('#claveCopy').onclick = () => copiar(clave, 'Clave copiada');
    $('#claveMsg').onclick = () => copiar(`Hola. Te blanqueé la clave del registro de la Monografía.\nIngresá a ${volver()} con tu correo (${em}) y esta clave provisoria: ${clave}\nAl ingresar, la página te va a pedir que elijas una contraseña nueva.`, 'Mensaje copiado');
    await recargar();
  });
}
function formDocente(d) {
  d = d || {}; const mis = docAsig[d.email] || new Set(), usadas = new Set();
  for (const a of alumnos.filter(x => x.supervisor === d.email && x.asignatura1)) { usadas.add(a.asignatura1); if (a.itinerario === 'interdisciplinario' && a.asignatura2) usadas.add(a.asignatura2); }
  openPanel(`<h2>${d.email ? 'Editar docente' : 'Nuevo docente'}</h2><p class="hint">Va a ver y registrar solo a los alumnos que le asignes.</p>
  <label for="de">Correo con el que va a ingresar</label><input id="de" name="email" type="email" required value="${esc(d.email)}" ${d.email ? 'readonly' : ''} placeholder="docente@dover.edu.ar">
  <label for="dn">Nombre y apellido</label><input id="dn" name="nombre" required autocomplete="off" value="${esc(d.nombre)}" placeholder="Patricia Castilla">
  <label class="chk"><input type="checkbox" name="coord" ${d.coordinador ? 'checked' : ''}> Coordinador/a: ve a todos los alumnos, los asigna y administra docentes</label>
  <label for="dcu">Cupo: cuántas monografías puede seguir (de 1 a 10)</label><input id="dcu" name="cupo" type="number" inputmode="numeric" min="1" max="10" step="1" required value="${esc(d.cupo ?? 1)}" style="max-width:140px" aria-describedby="hdcu"><p class="hint" id="hdcu">${d.email ? `Tiene ${activosDe(d.email)} asignado${activosDe(d.email) === 1 ? '' : 's'}. ` : ''}Cuenta los dos años del PD. El docente también lo puede cambiar en “Mi perfil”.</p>
  <fieldset class="bloque"><legend>Asignaturas que puede supervisar</legend><p class="hint">Solo le vas a poder asignar alumnos de estas asignaturas.</p>
  ${gruposAsig(x => x.activa || mis.has(x.codigo)).map(g => `<fieldset class="grupoAsig"><legend>${esc(g.grupo)}</legend>${g.items.map(x => `<label class="chk"><input type="checkbox" name="asig" value="${esc(x.codigo)}" ${mis.has(x.codigo) ? 'checked' : ''} ${usadas.has(x.codigo) ? 'data-usada="1"' : ''}> ${esc(x.nombre)}${usadas.has(x.codigo) ? ' <span class="hint">(la usa un alumno suyo)</span>' : ''}</label>`).join('')}</fieldset>`).join('')}
  <p class="ferr" id="feAsigD"></p></fieldset>${acts}`, async fd => {
    const x = { email: fd.get('email').trim().toLowerCase(), nombre: fd.get('nombre').trim(), coordinador: fd.get('coord') === 'on', cupo: Number(fd.get('cupo')) };
    const reactivar = () => { const b = $('#panel [type=submit]'); if (b) b.disabled = false; };
    if (!Number.isInteger(x.cupo) || x.cupo < 1 || x.cupo > 10) { toast('El cupo tiene que ser un número entero entre 1 y 10.'); $('#dcu').focus(); reactivar(); return; }
    if (d.email && x.cupo < activosDe(d.email)) { toast(`Tiene ${activosDe(d.email)} alumnos asignados: el cupo no puede ser menor. Traspasá alguno antes.`); $('#dcu').focus(); reactivar(); return; }
    if (!d.email && alumnos.some(a => a.email === x.email)) { toast('Ese correo es de un alumno.'); reactivar(); return; }
    const nuevas = new Set(fd.getAll('asig')), quitadas = [...mis].filter(c => !nuevas.has(c)), agregadas = [...nuevas].filter(c => !mis.has(c));
    const bloq = quitadas.filter(c => usadas.has(c));
    if (bloq.length) { $('#feAsigD').textContent = `No podés quitar ${bloq.map(nomAsig).join(', ')}: la usa un alumno de este docente. Reasignalo antes.`; reactivar(); return; }
    if (d.email) await q(sb.from('docentes').update({ nombre: x.nombre, coordinador: x.coordinador, cupo: x.cupo }).eq('email', d.email));
    else await q(sb.from('docentes').insert(x));
    if (quitadas.length) await q(sb.from('docente_asignaturas').delete().eq('email', x.email).in('asignatura', quitadas));
    if (agregadas.length) await q(sb.from('docente_asignaturas').insert(agregadas.map(c => ({ email: x.email, asignatura: c }))));
    closePanel(); toast(d.email ? 'Docente actualizado' : 'Docente agregado. Pedile que cree su cuenta con ese correo.');
    if (d.email === email && !x.coordinador) { location.reload(); return; }
    await recargar();
  });
}

/* ---------- docente: encuentro ---------- */
function guiaHTML(k, pedidos) {
  const t = TT[k] || TT.otra; if (!t.pedir.length) return '<p class="hint">Reunión de apoyo libre: no hay pedidos fijos.</p>';
  return `<div class="guia"><b>${esc(t.t)} · ${esc(t.d)}${t.et ? ' — ' + esc(t.et) : ''}</b><b>Qué pedirle (marcá lo que entregó)</b>${t.pedir.map(x => `<label class="chk" style="margin:4px 0"><input type="checkbox" name="ped" value="${esc(x)}" ${pedidos && pedidos[x] ? 'checked' : ''}> ${esc(x)}</label>`).join('')}
  <b>Qué preguntarle (tocá una para sumarla a tus sugerencias)</b>${t.preg.map(x => `<button type="button" class="qbtn" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
}
function critFields(c, CRIT = critId(sel)) {
  c = c || {};
  return CRIT.map(x => { const v = c[x.k] || {}; return `<div class="cbox"><h3>${x.k}. ${esc(x.n)} · ${x.max} puntos</h3><p class="hint">${esc(x.q)}</p>
  <label for="cp${x.k}">Puntaje</label><select id="cp${x.k}" name="p_${x.k}" data-crit="${x.k}"><option value="">Sin estimar</option>${Array.from({ length: x.max + 1 }, (_, i) => `<option value="${i}" ${String(v.p) === String(i) ? 'selected' : ''}>${i}</option>`).join('')}</select>
  <div class="desc" id="cd${x.k}"></div>
  <details><summary class="hint sumario">Ver todos los niveles</summary><ul class="bands" id="cb${x.k}">${x.b.map(b => `<li data-r="${b[0]}-${b[1]}"><b style="display:inline">${b[0] === b[1] ? b[0] : b[0] + '-' + b[1]} pts:</b> ${esc(b[2])}</li>`).join('')}<li data-r="0-0"><b style="display:inline">0 pts:</b> No alcanza ningún nivel.</li></ul></details>
  <label for="cn${x.k}">Comentario (lo ve el alumno)</label><textarea id="cn${x.k}" name="n_${x.k}" style="min-height:60px">${esc(v.nota)}</textarea></div>`; }).join('');
}
function pintarCrit(k, CRIT = critId(sel)) {
  const x = CRIT.find(c => c.k === k), s = $('#cp' + k); if (!x || !s) return;
  const p = s.value === '' ? null : Number(s.value), bd = banda(x, p);
  $('#cd' + k).textContent = p === null ? 'Elegí un puntaje para ver su descriptor.' : (bd ? bd[2] : 'No alcanza ningún nivel de los descriptores.');
  for (const li of $('#cb' + k).children) { const [lo, hi] = li.dataset.r.split('-').map(Number); li.classList.toggle('on', p !== null && p >= lo && p <= hi); }
}
function formEnc(e, ag) {
  const a = alumnos.find(x => x.id === sel); if (!a) return;
  const CRIT = critDe(a);
  e = e || { fecha: ag ? isoLocal(ag.inicio).f : today(), tipo: ag ? (ag.tipo || 'otra') : ORDEN.find(k => !encDe(a.id).some(x => x.tipo === k)) || 'otra', duracion_min: ag ? ag.duracion_min : 20 };
  const turnos = agenda.filter(x => x.alumno_id === a.id && (x.estado === 'programado' || (e.id && x.encuentro_id === e.id)));
  const turnoSel = ag ? ag.id : e.id ? (turnos.find(x => x.encuentro_id === e.id) || {}).id : (turnos.find(x => x.tipo === e.tipo) || {}).id;
  const selTurno = turnos.length ? `<label for="eag">Turno de la agenda</label><select id="eag" name="agenda" ${ag ? 'data-fijo="1"' : ''}><option value="">No corresponde a un turno agendado</option>${turnos.map(x => `<option value="${esc(x.id)}" data-tipo="${esc(x.tipo || 'otra')}" ${x.id === turnoSel ? 'selected' : ''}>${esc(tituloAg(x))} · ${esc(fDiaLargo(x.inicio))}</option>`).join('')}</select><p class="hint">Al guardar, el turno queda como realizado en la agenda del alumno.</p>` : '';
  const hh = histCrit(a.id), prev = hh.length ? JSON.parse(JSON.stringify(hh.at(-1).crit)) : null;
  openPanel(`<h2>${e.id ? 'Editar encuentro' : 'Registrar encuentro'}</h2><p class="hint">${esc(a.codigo)}${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''}</p>
  <div class="row2"><div><label for="ef">Fecha</label><input id="ef" type="date" name="fecha" required value="${esc(e.fecha)}"></div><div><label for="ed">Duración (min)</label><input id="ed" type="number" min="0" max="600" step="5" name="duracion" value="${esc(e.duracion_min)}"></div></div>
  ${selTurno}<label for="et">Tipo de encuentro</label><select id="et" name="tipo">${TIPOS.map(t => `<option value="${esc(t.k)}" ${e.tipo === t.k ? 'selected' : ''}>${esc(t.t)} · ${esc(t.d)}${t.ob ? ' (obligatoria)' : ''}${t.et ? ' — ' + esc(t.et) : ''}</option>`).join('')}</select>
  <div id="guiaE">${guiaHTML(e.tipo, e.pedidos)}</div>
  <label for="em">Temas tratados</label><textarea id="em" name="temas">${esc(e.temas)}</textarea>
  <label for="es">Sugerencias y preguntas que le diste (las ve el alumno)</label><textarea id="es" name="sugerencias">${esc(e.sugerencias)}</textarea><p class="hint">Preguntas abiertas y orientaciones, sin corregir ni reescribir su texto.</p>
  <label for="ea">Material entregado por el alumno</label><textarea id="ea" name="material">${esc(e.material)}</textarea>
  <label for="el">Enlace al material (opcional; por ejemplo, Google Drive)</label><input id="el" type="url" name="enlace" value="${esc(e.enlace)}" placeholder="https://…">
  <div class="row2"><div><label for="ep">Próximos pasos</label><textarea id="ep" name="proximos">${esc(e.proximos)}</textarea></div><div><label for="eq">Fecha de la próxima entrega</label><input id="eq" type="date" name="proxima" value="${esc(e.proxima_fecha)}"></div></div>
  <details class="cbox" style="padding:14px" ${e.crit || !e.id ? 'open' : ''}><summary class="sumario" style="font-weight:600">Estimación de criterios en este encuentro</summary><p class="hint">${e.id ? 'Estimación guardada en este encuentro.' : 'Viene completada con la estimación anterior: cambiá solo lo que se movió. Si dejás todo en “Sin estimar” y sin comentarios, este encuentro no suma una estimación.'}</p>${critFields(e.id ? e.crit : prev)}</details>
  <label class="chk"><input type="checkbox" name="rpf" ${e.registrado_rpf ? 'checked' : ''}> Ya anoté mes, año del PD e iniciales en el formulario de reflexión y progreso</label><p class="hint">Solo hace falta en las tres reflexiones obligatorias.</p>${acts}`, async fd => {
    const tipo = fd.get('tipo');
    const d = { alumno_id: a.id, fecha: fd.get('fecha'), tipo, duracion_min: Number(fd.get('duracion')) || 0, temas: fd.get('temas').trim() || null, sugerencias: fd.get('sugerencias').trim() || null, material: fd.get('material').trim() || null, enlace: fd.get('enlace').trim() || null, proximos: fd.get('proximos').trim() || null, proxima_fecha: fd.get('proxima') || null, registrado_rpf: fd.get('rpf') === 'on', pedidos: Object.fromEntries((TT[tipo] || TT.otra).pedir.map(x => [x, fd.getAll('ped').includes(x)])) };
    let id = e.id;
    if (id) await q(sb.from('encuentros').update(d).eq('id', id));
    else id = (await q(sb.from('encuentros').insert(d).select('id').single())).id;
    const filas = [];
    for (const x of CRIT) { const p = fd.get('p_' + x.k), n = (fd.get('n_' + x.k) || '').trim(); if (p !== '' && p != null) filas.push({ encuentro_id: id, criterio: x.k, puntaje: Number(p), comentario: n || null }); }
    const antes = e.id ? JSON.stringify(CRIT.map(x => [x.k, pv(e.crit || {}, x.k), ((e.crit || {})[x.k] || {}).nota || null])) : null;
    const despues = JSON.stringify(CRIT.map(x => { const f = filas.find(y => y.criterio === x.k); return [x.k, f ? f.puntaje : null, f ? f.comentario : null]; }));
    await q(sb.from('estimaciones').delete().eq('encuentro_id', id));
    if (filas.length) await q(sb.from('estimaciones').insert(filas));
    if (e.id && antes !== despues) { try { await q(sb.from('encuentros_cambios').insert({ encuentro_id: id, campos: ['criterios'] })); } catch (er) { /* el historial no debe frenar el guardado */ } }
    const turno = fd.get('agenda') || null, previo = agenda.find(x => x.encuentro_id === id);
    if (previo && previo.id !== turno) await q(sb.from('agenda').update({ estado: 'programado', encuentro_id: null }).eq('id', previo.id));
    if (turno) await q(sb.from('agenda').update({ estado: 'realizado', encuentro_id: id }).eq('id', turno));
    closePanel(); toast('Encuentro guardado' + (turno ? ' y marcado como realizado en la agenda' : '')); await recargar();
  });
  for (const x of CRIT) pintarCrit(x.k);
}

/* ---------- docente: informe para el alumno ---------- */
const SECC = [['avance', 'Tu avance en los encuentros', 1], ['material', 'Lo que entregaste', 1], ['pendiente', 'Lo que falta entregar', 1], ['sug', 'Sugerencias y preguntas para seguir pensando', 1], ['crit', 'Cómo vas en los criterios de evaluación', 1], ['prox', 'Próximos pasos', 1], ['sem', 'Semáforo de viabilidad', 0]];
function informe(a, o) {
  const CRIT = critDe(a), TM = totMax(CRIT);
  const es = encDe(a.id).slice().reverse(), hechos = new Set(es.map(e => e.tipo)), hoy = new Date().toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
  const H = [], T = []; const h2 = t => { H.push('<h2>' + esc(t) + '</h2>'); T.push('', '== ' + t.toUpperCase() + ' =='); };
  H.push(`<h1>Informe de seguimiento de tu Monografía</h1><p class="m">${esc(a.codigo)}${a.nombre && a.nombre !== a.codigo ? ' · ' + esc(a.nombre) : ''} · ${esc(hoy)}</p>`); T.push('INFORME DE SEGUIMIENTO DE TU MONOGRAFÍA', a.codigo + (a.nombre ? ' · ' + a.nombre : '') + ' · ' + hoy);
  H.push(`<p><b>Tema:</b> ${esc(a.tema || 'sin definir')}<br><b>Pregunta de investigación:</b> ${esc(a.pregunta || 'todavía sin formular')}</p>`); T.push('Tema: ' + (a.tema || 'sin definir'), 'Pregunta de investigación: ' + (a.pregunta || 'todavía sin formular'));
  if (o.msg) { h2('Mensaje de tu docente'); H.push('<p>' + esc(o.msg).replace(/\n/g, '<br>') + '</p>'); T.push(o.msg); }
  const sem = priv[a.id]?.semaforo; if (o.sem && sem) { h2('Semáforo de viabilidad'); H.push('<p>' + esc(SEM[sem]) + '</p>'); T.push(SEM[sem]); }
  if (o.avance) { h2('Tu avance en los encuentros'); H.push('<table><thead><tr><th>Encuentro</th><th>Etapa</th><th>Estado</th></tr></thead><tbody>' + ORDEN.map(k => { const t = TT[k], e = es.filter(x => x.tipo === k).pop(); T.push(`${hechos.has(k) ? '[x]' : '[ ]'} ${t.t} · ${t.d}${t.ob ? ' (obligatoria)' : ''} — ${t.et}${e ? ' · ' + e.fecha : ''}`); return `<tr><td>${esc(t.t)} · ${esc(t.d)}${t.ob ? ' (obligatoria)' : ''}</td><td>${esc(t.et)}</td><td>${e ? 'Realizado el ' + esc(fcorta(e.fecha)) : 'Pendiente'}</td></tr>`; }).join('') + '</tbody></table>'); }
  if (o.material) { const m = es.filter(e => e.material || e.enlace || (e.pedidos && Object.values(e.pedidos).some(Boolean))); h2('Lo que entregaste');
    if (!m.length) { H.push('<p>Todavía no hay entregas registradas.</p>'); T.push('Todavía no hay entregas registradas.'); }
    else { H.push('<ul>' + m.map(e => { const it = [...Object.entries(e.pedidos || {}).filter(([, v]) => v).map(([k]) => k), e.material, e.enlace ? 'Enlace: ' + e.enlace : ''].filter(Boolean); T.push('- ' + e.fecha + ' (' + (TT[e.tipo] || TT.otra).t + '): ' + it.join('; ')); return '<li><b>' + esc(fcorta(e.fecha)) + ' · ' + esc((TT[e.tipo] || TT.otra).t) + ':</b> ' + it.map(esc).join('; ') + '</li>'; }).join('') + '</ul>'); } }
  if (o.pendiente) { const pend = []; for (const e of es) for (const [k, v] of Object.entries(e.pedidos || {})) if (!v) pend.push([e, k]); const nx = ORDEN.find(k => !hechos.has(k)); h2('Lo que falta entregar');
    if (!pend.length && !nx) { H.push('<p>No tenés entregas pendientes.</p>'); T.push('No tenés entregas pendientes.'); }
    else { H.push('<ul>' + pend.map(([e, k]) => { T.push('- ' + k + ' (pedido en ' + (TT[e.tipo] || TT.otra).t + ')'); return '<li>' + esc(k) + ' <span class="m">(pedido en ' + esc((TT[e.tipo] || TT.otra).t) + ')</span></li>'; }).join('') + (nx ? TT[nx].pedir.map(x => { T.push('- ' + x + ' (para ' + TT[nx].t + ')'); return '<li>' + esc(x) + ' <span class="m">(para ' + esc(TT[nx].t + ' · ' + TT[nx].d) + ')</span></li>'; }).join('') : '') + '</ul>'); } }
  if (o.sug) { const sg = es.filter(e => e.sugerencias).slice(-o.nsug); h2('Sugerencias y preguntas para seguir pensando');
    if (!sg.length) { H.push('<p>Sin sugerencias registradas.</p>'); T.push('Sin sugerencias registradas.'); }
    else sg.forEach(e => { H.push('<p><b>' + esc(fcorta(e.fecha)) + ' · ' + esc((TT[e.tipo] || TT.otra).t) + '</b><br>' + esc(e.sugerencias).replace(/\n/g, '<br>') + '</p>'); T.push(e.fecha + ' · ' + (TT[e.tipo] || TT.otra).t + ':', e.sugerencias); }); }
  if (o.crit) { const hc = histCrit(a.id); h2('Cómo vas en los criterios de evaluación');
    if (!hc.length) { H.push('<p>Todavía no hay estimaciones.</p>'); T.push('Todavía no hay estimaciones.'); }
    else { const last = hc.at(-1).crit;
      H.push('<p class="m">Es una estimación orientativa de tu docente para ayudarte a mejorar. No es tu nota: la monografía la evalúa un examinador del IB sobre ' + TM + ' puntos.</p>'); T.push('Estimación orientativa de tu supervisor. No es tu nota: la monografía la evalúa un examinador del IB sobre 30 puntos.');
      if (hc.length > 1) H.push('<table><thead><tr><th>Fecha</th>' + CRIT.map(x => '<th>' + x.k + '</th>').join('') + '<th>Total</th></tr></thead><tbody>' + hc.map(r => { T.push(r.fecha + ': ' + CRIT.map(x => x.k + ' ' + (pv(r.crit, x.k) ?? '-')).join(', ') + ' · Total ' + tot(r.crit, CRIT) + '/' + TM); return '<tr><td>' + esc(fcorta(r.fecha)) + '</td>' + CRIT.map(x => '<td>' + (pv(r.crit, x.k) ?? '–') + '/' + x.max + '</td>').join('') + '<td>' + tot(r.crit, CRIT) + '/' + TM + '</td></tr>'; }).join('') + '</tbody></table>');
      H.push('<table><thead><tr><th>Criterio</th><th>Dónde estás</th><th>Para mejorar</th></tr></thead><tbody>' + CRIT.map(x => { const v = pv(last, x.k), bd = banda(x, v), n = o.notas && last[x.k] && last[x.k].nota; T.push(`${x.k}. ${x.n} (${v ?? '-'}/${x.max}): ${v === null ? 'sin estimar' : (bd ? bd[2] : 'no alcanza ningún nivel')} → ${siguiente(x, v)}${n ? ' · Comentario: ' + n : ''}`); return '<tr><td><b>' + x.k + '. ' + esc(x.n) + '</b><br>' + (v ?? '–') + '/' + x.max + '</td><td>' + esc(v === null ? 'Sin estimar' : (bd ? bd[2] : 'No alcanza ningún nivel.')) + (n ? '<br><span class="m">Comentario: ' + esc(n) + '</span>' : '') + '</td><td>' + esc(siguiente(x, v)) + '</td></tr>'; }).join('') + '</tbody></table>'); } }
  if (o.prox) { const e = es.filter(x => x.proximos).pop(), nx = ORDEN.find(k => !hechos.has(k)); h2('Próximos pasos');
    if (e) { H.push('<p>' + esc(e.proximos).replace(/\n/g, '<br>') + (e.proxima_fecha ? '<br><b>Fecha de entrega: ' + esc(fcorta(e.proxima_fecha)) + '</b>' : '') + '</p>'); T.push(e.proximos + (e.proxima_fecha ? ' (fecha: ' + e.proxima_fecha + ')' : '')); }
    if (nx) { H.push('<p><b>Próximo encuentro:</b> ' + esc(TT[nx].t + ' · ' + TT[nx].d + (TT[nx].ob ? ' (obligatoria)' : '') + ' — ' + TT[nx].et) + '</p>'); T.push('Próximo encuentro: ' + TT[nx].t + ' · ' + TT[nx].d + ' — ' + TT[nx].et); }
    if (!e && !nx) { H.push('<p>Completaste los seis encuentros.</p>'); T.push('Completaste los seis encuentros.'); } }
  const body = H.join('\n');
  const doc = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Informe ${esc(a.codigo)}</title><style>body{font:15px/1.55 system-ui,sans-serif;color:#111;max-width:780px;margin:32px auto;padding:0 20px}h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:26px 0 8px;border-bottom:2px solid #ff4f00;padding-bottom:4px}table{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0}th,td{border-bottom:1px solid #ddd;padding:7px;text-align:left;vertical-align:top}th{color:#555;font-weight:500}.m{color:#555;font-size:13px}@media print{body{margin:0}}</style></head><body>${body}<p class="m" style="margin-top:32px">Para imprimir o guardar como PDF: abrí este archivo en el navegador y usá Imprimir.</p></body></html>`;
  return { body, doc: trHTML(doc), txt: trLineas(T.join('\n').replace(/\n{3,}/g, '\n\n')) };
}
function formInforme(a) {
  infA = a;
  openPanel(`<h2>Informe para el alumno</h2><p class="hint">${esc(a.codigo)} · Elegí qué incluir. Las notas privadas nunca se incluyen. El alumno también ve su avance al ingresar con su cuenta.</p>
  <div class="checks">${SECC.map(([k, t, on]) => `<label class="chk" style="margin:6px 0"><input type="checkbox" name="s_${k}" ${on ? 'checked' : ''}> ${esc(t)}</label>`).join('')}
  <label class="chk" style="margin:6px 0"><input type="checkbox" name="s_notas" checked> Incluir los comentarios de cada criterio</label>
  <label for="nsug">Cantidad de encuentros con sugerencias a incluir</label><select id="nsug" name="nsug"><option value="1">El último</option><option value="3" selected>Los 3 últimos</option><option value="99">Todos</option></select></div>
  <label for="msg">Mensaje para el alumno (opcional)</label><textarea id="msg" name="msg"></textarea>
  <div class="prev" id="infPrev"></div>
  <div class="pact"><button class="btn" type="button" data-act="close">Cerrar</button><button class="btn" type="button" id="infCopy">Copiar texto</button><button class="btn pri" type="button" id="infDl">Descargar informe</button></div>`, null);
  pintarInforme();
}
function optsInforme() { const f = new FormData($('#panel')), o = {}; for (const [k] of SECC) o[k] = f.get('s_' + k) === 'on'; o.notas = f.get('s_notas') === 'on'; o.nsug = Number(f.get('nsug')) || 3; o.msg = (f.get('msg') || '').trim(); return o; }
function pintarInforme() { if (infA && $('#infPrev')) $('#infPrev').innerHTML = informe(infA, optsInforme()).body; }

/* ---------- estudiante: reflexiones ---------- */
async function guardarReflexion(r) {
  const a = alumnoActual(); const fecha = $('#rFecha').value || today(), texto = $('#rTexto').value.trim();
  if (!texto) { toast('Escribí algo antes de guardar.'); return; }
  await q(sb.from('reflexiones').insert({ alumno_id: a.id, fecha, texto }));
  toast('Entrada guardada'); await recargar();
}
function formReflexion(r) {
  if (!r) return;
  openPanel(`<h2>Editar entrada</h2><label for="xf">Fecha</label><input id="xf" type="date" name="fecha" value="${esc(r.fecha)}" required>
  <label for="xt">Texto</label><textarea id="xt" name="texto" style="min-height:220px" required>${esc(r.texto)}</textarea>${acts}`, async fd => {
    await q(sb.from('reflexiones').update({ fecha: fd.get('fecha'), texto: fd.get('texto').trim() }).eq('id', r.id));
    closePanel(); toast('Entrada actualizada'); await recargar();
  });
}

/* ---------- estudiante: formulario "Del área a la pregunta" ---------- */
const AREAS = ['Aprendizaje automático supervisado', 'Aprendizaje no supervisado (agrupamiento)', 'Redes neuronales y aprendizaje profundo', 'Visión por computadora', 'Procesamiento del lenguaje natural', 'Sistemas de recomendación', 'Aprendizaje por refuerzo', 'Algoritmos y estructuras de datos', 'Ciberseguridad y criptografía', 'Redes'];
const MET = ['Exactitud', 'Precisión', 'Exhaustividad (recall)', 'F1', 'Matriz de confusión', 'MSE, RMSE o MAE', 'R²', 'Tiempo de entrenamiento', 'Tiempo de predicción', 'Tiempo de ejecución', 'Uso de memoria', 'Sobreajuste'];
const CLASIF = ['Precisión', 'Exhaustividad (recall)', 'F1', 'Matriz de confusión'], REGR = ['MSE, RMSE o MAE', 'R²'];
const VIAB = [['info', 'Es un problema de Informática', 'No de sociedad, economía o historia de la tecnología.'], ['noIA', 'No es construir un producto para un cliente', 'Y no reutiliza tu Evaluación Interna.'], ['fuentes', 'Encontré al menos 3 fuentes académicas', 'Artículos revisados por pares, actas de congresos o libros.'], ['datos', 'Los datos son accesibles y su licencia permite usarlos', 'Y alcanzan para medir lo que quiero.'], ['equipo', 'Mi computadora (o Google Colab) alcanza para hacer las pruebas', 'Probá con una parte de los datos antes de decidir.'], ['medir', 'Puedo medir cada métrica y repetir las pruebas', 'Varias ejecuciones o validación cruzada.'], ['tiempo', 'Lo puedo hacer en unas 40 horas', 'Incluye investigar, medir y escribir.'], ['palabras', 'Cabe en 4.000 palabras', 'Ni tan amplia que quede superficial, ni tan estrecha que no dé para analizar.'], ['etica', 'No tiene problemas éticos o legales', 'Datos personales, sesgos, permisos.']];
const CAMPOS = ['area', 'porque', 'tema', 'lecturas', 'foco', 'enfoque', 'objeto', 'datos', 'vi', 'otraMet', 'cond', 'pi', 'fuentes', 'dudas'];
const G = ['tipo', 'bal', 'err', 'cost'];
const seg = (name, opts, val) => `<div class="seg" role="radiogroup">${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${val === v ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>`;
function formPIHTML(d) {
  const v = d.v || {}, g = d.g || {}, met = d.met || [];
  const inp = (k, ph) => `<input type="text" id="pi_${k}" name="${k}" value="${esc(d[k])}" placeholder="${esc(ph)}">`;
  const ta = (k, ph) => `<textarea id="pi_${k}" name="${k}" placeholder="${esc(ph)}">${esc(d[k])}</textarea>`;
  return `<form id="fPI" autocomplete="off" onsubmit="return false">
  <section class="card" style="margin-bottom:16px"><h2 style="font-size:28px">Del área de interés a la pregunta</h2><p class="hint">Cinco pasos, cada uno más preciso. Tu docente ve lo que guardes acá.${props[alumnoActual().id] ? ' Última vez guardado: ' + esc(new Date(props[alumnoActual().id].actualizado).toLocaleString(LOC)) + '.' : ''}</p></section>
  <fieldset class="step"><legend>Paso 1 de 5</legend><h3>Área de interés</h3><p class="hint">Un campo amplio. Ejemplo: aprendizaje automático.</p>
  <div class="chips2" style="margin-top:10px">${AREAS.map(a => `<label><input type="radio" name="areaChip" value="${esc(a)}" ${d.area === a ? 'checked' : ''}>${esc(a)}</label>`).join('')}</div>
  <label for="piArea">Área elegida</label><input type="text" id="piArea" name="area" value="${esc(d.area)}">
  <label for="pi_porque">¿Por qué te interesa?</label>${ta('porque', '')}</fieldset>
  <fieldset class="step"><legend>Paso 2 de 5</legend><h3>Tema</h3><p class="hint">Una parte concreta del área. Ejemplo: clasificación supervisada de imágenes.</p>
  <label for="pi_tema">Tema</label>${inp('tema', 'p. ej., clasificación supervisada de imágenes')}
  <label for="pi_lecturas">¿Qué leíste hasta ahora?</label>${ta('lecturas', 'Artículos, libros, documentación')}</fieldset>
  <fieldset class="step"><legend>Paso 3 de 5</legend><h3>Foco</h3><p class="hint">Qué aspecto medible vas a investigar. Ejemplo: efecto de la función del núcleo de una SVM en la precisión.</p>
  <label for="pi_foco">Foco</label>${inp('foco', '')}
  <label for="pi_enfoque">¿Cómo vas a obtener los datos?</label><select id="pi_enfoque" name="enfoque"><option value="">Elegí una opción</option>${['Entrenar y evaluar modelos con un conjunto de datos público', 'Experimento propio (pruebas de algoritmos o modelos)', 'Simulación', 'Revisión estructurada de bibliografía y datos secundarios'].map(o => `<option ${d.enfoque === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
  <p class="hint">Si tu idea es construir una app o un sistema para alguien, eso es una Evaluación Interna: convertila en un experimento que compare enfoques.</p></fieldset>
  <fieldset class="step"><legend>Paso 4 de 5</legend><h3>Pregunta</h3>
  <label for="pi_objeto">¿Qué modelos, algoritmos o configuraciones comparás?</label>${inp('objeto', 'p. ej., SVM con núcleo lineal, polinómico y RBF')}
  <label for="pi_datos">¿Con qué datos?</label>${inp('datos', 'p. ej., MNIST')}
  <label for="pi_vi">¿Qué vas a cambiar? (variable independiente)</label>${inp('vi', 'p. ej., la función del núcleo')}
  <div class="guia"><b>Cómo elegir tus métricas</b><p class="hint">Se eligen antes de medir, según el tipo de problema y lo que importa en tu pregunta.</p>
  <div class="qrow"><span>¿Qué predice tu modelo o qué medís?<small>Una categoría (clasificación), un número (regresión) o el costo de un algoritmo (tiempo, memoria).</small></span>${seg('g_tipo', [['clasif', 'Una categoría'], ['regr', 'Un número'], ['algo', 'Costo de un algoritmo']], g.tipo)}</div>
  <div class="qrow" data-solo="clasif"><span>¿Las clases tienen cantidades parecidas de ejemplos?<small>MNIST sí; un conjunto de transacciones con fraude, no.</small></span>${seg('g_bal', [['si', 'Sí'], ['nose', 'No sé'], ['no', 'No']], g.bal)}</div>
  <div class="qrow" data-solo="clasif"><span>¿Qué error es más grave?<small>Falso positivo: un correo bueno va a spam. Falso negativo: no se detecta un tumor.</small></span>${seg('g_err', [['fp', 'Falso positivo'], ['fn', 'Falso negativo'], ['igual', 'Ambos igual']], g.err)}</div>
  <div class="qrow" data-nosolo="algo"><span>¿Tu pregunta compara también el costo computacional?</span>${seg('g_cost', [['si', 'Sí'], ['no', 'No']], g.cost)}</div>
  <div class="rec" id="piRec"></div></div>
  <div class="lbl" style="font-size:15px;font-weight:500;margin:16px 0 6px">¿Qué vas a medir? (métricas)</div>
  <div class="chips2">${MET.map(m => `<label><input type="checkbox" name="met" value="${esc(m)}" ${met.includes(m) ? 'checked' : ''}>${esc(m)}</label>`).join('')}</div>
  <label for="pi_otraMet">Otras métricas</label>${inp('otraMet', '')}
  <label for="pi_cond">¿En qué condiciones?</label>${ta('cond', 'p. ej., Python con scikit-learn, mismo preprocesamiento, misma división 80/20, validación cruzada de 5 particiones')}
  <label for="pi_pi">Tu pregunta de investigación</label>${ta('pi', '¿…?')}
  <ul class="fb" id="piFb" aria-live="polite"></ul></fieldset>
  <fieldset class="step"><legend>Paso 5 de 5</legend><h3>Prueba de viabilidad</h3><p class="hint">Un “No” o “No sé” no es un fracaso: es algo para hablar con tu docente.</p>
  ${VIAB.map(([k, t, s]) => `<div class="qrow"><span>${esc(t)}<small>${esc(s)}</small></span>${seg('v_' + k, [['Sí', 'Sí'], ['No sé', 'No sé'], ['No', 'No']], v[k])}</div>`).join('')}
  <label for="pi_fuentes">Fuentes académicas que encontraste (una por línea)</label>${ta('fuentes', 'Autor, año, título')}
  <label for="pi_dudas">Dudas para tu docente</label>${ta('dudas', '')}
  <div class="verdict" id="piVerdict" style="display:flex;gap:14px;align-items:center;padding:16px;border-radius:10px;background:var(--soft);margin-top:16px"><span class="dot" style="width:20px;height:20px"></span><span><b id="piVT"></b><br><span class="hint" id="piVS"></span></span></div></fieldset>
  <div class="saveBar"><button class="btn acc" type="button" data-act="savePI">Guardar mi propuesta</button><span class="hint" id="piEstado">${piSucio ? 'Cambios sin guardar' : ''}</span></div></form>`;
}
const gv = k => { const c = document.querySelector(`[name=g_${k}]:checked`); return c ? c.value : ''; };
function leerPI() {
  const f = $('#fPI'); if (!f) return borradorPI || {};
  const fd = new FormData(f), d = {};
  for (const k of CAMPOS) d[k] = String(fd.get(k) || '').trim();
  d.met = fd.getAll('met'); d.g = {}; for (const k of G) d.g[k] = gv(k);
  d.v = {}; for (const [k] of VIAB) d.v[k] = String(fd.get('v_' + k) || '');
  return d;
}
function sugerirMet() {
  const t = gv('tipo'), b = gv('bal'), e = gv('err'), c = gv('cost'), m = [], r = [];
  if (!t) return null;
  if (t === 'clasif') {
    m.push('Matriz de confusión'); r.push('Matriz de confusión: para explicar qué clases confunde el modelo.');
    if (b === 'si') { m.push('Exactitud'); r.push('Exactitud: con clases equilibradas es una medida justa del acierto general.'); }
    else r.push(b === 'no' ? 'Con clases desequilibradas la exactitud engaña: un detector de fraude que siempre dice “normal” puede acertar el 99 %.' : 'Si no sabés si las clases están equilibradas, contá los ejemplos de cada clase.');
    if (e === 'fp') { m.push('Precisión'); r.push('Precisión: porque marcar algo que no es resulta caro.'); }
    else if (e === 'fn') { m.push('Exhaustividad (recall)'); r.push('Exhaustividad: porque dejar pasar un caso real resulta caro.'); }
    if (e === 'igual' || b !== 'si') { m.push('F1'); r.push('F1: resume precisión y exhaustividad en un número.'); }
    m.push('Sobreajuste'); r.push('Sobreajuste: compará el resultado con datos de entrenamiento y de prueba.');
  } else if (t === 'regr') {
    m.push('MSE, RMSE o MAE', 'R²', 'Sobreajuste'); r.push('RMSE o MAE: el error medio en las unidades de lo que predecís.', 'R²: qué parte de la variación explica el modelo; usala junto con una métrica de error.', 'No uses exactitud, precisión ni F1: son de clasificación.', 'Sobreajuste: compará entrenamiento y prueba.');
  } else { m.push('Tiempo de ejecución', 'Uso de memoria'); r.push('Tiempo de ejecución y uso de memoria: medilos varias veces y promediá. Relacionalos con la complejidad teórica (Big O).'); }
  if (c === 'si' && t !== 'algo') { m.push('Tiempo de entrenamiento', 'Tiempo de predicción'); r.push('Tiempos de entrenamiento y de predicción: tu pregunta compara costo computacional.'); }
  return { m: [...new Set(m)], r };
}
function revisarPI(d) {
  const p = d.pi, out = [];
  if (!p) return [['w', 'Todavía no escribiste la pregunta.']];
  const lo = p.toLowerCase();
  if (!/[¿?]/.test(p)) out.push(['w', 'Formulala como pregunta, con signos de interrogación.']);
  if ((p.match(/\?/g) || []).length > 1) out.push(['b', 'Tiene más de una pregunta. Quedate con una sola.']);
  const vagas = ['mejor', 'óptimo', 'optimo', 'eficaz', 'eficiente', 'bueno', 'ideal'].filter(w => new RegExp('(^|[^\\p{L}])' + w + '([^\\p{L}]|$)', 'u').test(lo));
  if (vagas.length) out.push(['w', `“${vagas.join('”, “')}” es vago: ¿según qué métrica? Nombrala en la pregunta.`]);
  if (/^¿?\s*(qué es|que es|cómo funciona|como funciona)/.test(lo)) out.push(['b', 'Parece descriptiva: no hay nada que medir.']);
  if (/\b(crear|desarrollar|diseñar|construir|programar)\b.*\b(app|aplicación|aplicacion|sistema|página|pagina|software|juego|chatbot)\b/.test(lo)) out.push(['b', 'Suena a construir un producto (Evaluación Interna). Convertilo en un experimento que compare enfoques.']);
  if (/^¿?\s*(es|son|puede|pueden|hay)\b/.test(lo)) out.push(['w', 'Parece que se responde con sí o no. Probá con “¿En qué medida…?” o “¿Qué efecto tiene…?”.']);
  if (d.met.length > 5) out.push(['w', 'Marcaste ' + d.met.length + ' métricas. Con 2 a 4 bien explicadas alcanza.']);
  if (d.g.tipo === 'regr' && d.met.some(m => CLASIF.includes(m) || m === 'Exactitud')) out.push(['b', 'Tu modelo predice un número, pero marcaste métricas de clasificación.']);
  if (d.g.tipo === 'clasif' && d.met.some(m => REGR.includes(m))) out.push(['b', 'Tu modelo predice una categoría, pero marcaste métricas de regresión.']);
  if (d.met.some(m => CLASIF.includes(m)) && d.met.some(m => REGR.includes(m))) out.push(['b', 'Mezclaste métricas de clasificación y de regresión. Elegí las que correspondan a tu problema.']);
  if (!d.met.length && !d.otraMet) out.push(['w', 'Marcá qué vas a medir.']);
  if (d.objeto) { const pal = d.objeto.toLowerCase().split(/[\s,()]+/).filter(w => w.length > 2 && !['los', 'las', 'del', 'con', 'para', 'entre'].includes(w)); out.push(pal.some(w => lo.includes(w)) ? ['ok', 'Nombra lo que vas a comparar: bien.'] : ['w', 'La pregunta no menciona lo que vas a comparar.']); }
  const n = p.split(/\s+/).length;
  if (n < 10) out.push(['w', 'Es muy corta: probablemente falten condiciones o métricas.']);
  if (n > 60) out.push(['w', 'Es muy larga: revisá si estás metiendo dos preguntas en una.']);
  if (!out.some(x => x[0] !== 'ok')) out.push(['ok', 'Se ve bien delimitada. Revisala igual con tu docente.']);
  return out;
}
function veredicto(d, fb) {
  const vals = Object.values(d.v || {}), no = vals.filter(x => x === 'No').length, ns = vals.filter(x => x === 'No sé').length, sin = vals.filter(x => !x).length;
  if (!d.pi && sin === vals.length) return ['', 'Completá los pasos', 'Tu evaluación aparece acá.'];
  if (d.v.info === 'No' || d.v.noIA === 'No' || fb.some(x => x[0] === 'b')) return ['rojo', 'Hay que replantear antes de seguir', 'Revisá las alertas en rojo y hablalo con tu docente.'];
  if (no || ns > 2 || fb.some(x => x[0] === 'w') || sin) return ['amarillo', 'Va bien, pero necesita ajustes', 'Resolvé los puntos pendientes o hablalos en la próxima reunión.'];
  return ['verde', 'Lista para discutir con tu docente', 'Tu pregunta parece delimitada y viable.'];
}
function pintarPI() {
  const f = $('#fPI'); if (!f) return;
  const t = gv('tipo');
  for (const q2 of f.querySelectorAll('[data-solo]')) q2.hidden = t !== q2.dataset.solo;
  for (const q2 of f.querySelectorAll('[data-nosolo]')) q2.hidden = t === q2.dataset.nosolo;
  const s = sugerirMet();
  $('#piRec').innerHTML = s ? '<b>Métricas sugeridas</b><ul>' + s.r.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><button class="btn" type="button" data-act="aplicarMet" style="margin-top:8px">Marcar las sugeridas</button>' : '<b>Respondé primero qué predice tu modelo o qué medís.</b>';
  const d = leerPI(), fb = revisarPI(d), v = veredicto(d, fb);
  $('#piFb').innerHTML = fb.map(([c, x]) => `<li class="${c}">${esc(x)}</li>`).join('');
  const dot = $('#piVerdict .dot'); dot.className = 'dot ' + v[0]; $('#piVT').textContent = v[1]; $('#piVS').textContent = v[2];
  $('#piEstado').textContent = piSucio ? 'Cambios sin guardar' : '';
}
async function guardarPI() {
  const a = alumnoActual(), d = leerPI(), fb = revisarPI(d); d.veredicto = veredicto(d, fb)[1];
  await q(sb.from('propuestas_pi').upsert({ alumno_id: a.id, datos: d }));
  piSucio = false; borradorPI = null; toast('Propuesta guardada. Tu docente ya la puede ver.'); await recargar();
}
function resumenPI(d) {
  const v = d.v || {}, g = d.g || {};
  return [`1. Área de interés: ${d.area || '-'}`, d.porque ? `   Por qué: ${d.porque}` : '', `2. Tema: ${d.tema || '-'}`, d.lecturas ? `   Lecturas: ${d.lecturas}` : '',
    `3. Foco: ${d.foco || '-'}`, `   Obtención de datos: ${d.enfoque || '-'}`,
    `4. Pregunta: ${d.pi || '-'}`, `   Qué compara: ${d.objeto || '-'}`, `   Datos: ${d.datos || '-'}`, `   Qué cambia: ${d.vi || '-'}`,
    `   Tipo de problema: ${g.tipo === 'clasif' ? 'clasificación' : g.tipo === 'regr' ? 'regresión' : g.tipo === 'algo' ? 'costo de un algoritmo' : '-'}`,
    `   Qué mide: ${[...(d.met || []), d.otraMet].filter(Boolean).join(', ') || '-'}`, `   Condiciones: ${d.cond || '-'}`,
    '5. Viabilidad:', ...VIAB.map(([k, t]) => `   - ${t}: ${v[k] || 'sin responder'}`),
    d.fuentes ? '   Fuentes:\n' + d.fuentes.split('\n').filter(Boolean).map(s => '     · ' + s.trim()).join('\n') : '',
    d.dudas ? 'Dudas: ' + d.dudas : '', d.veredicto ? '\nAutoevaluación del alumno: ' + d.veredicto : ''].filter(x => x !== '').join('\n');
}

boot().catch(e => fail('Algo salió mal al iniciar: ' + (e.message || e)));
