// Idioma (español / inglés) y tema (día / noche / automático).
// La página está escrita en español. En inglés, cada texto que aparece en pantalla se reemplaza
// por su traducción (diccionario EN y patrones PAT, en en.js). Lo que escribe cada persona no se traduce.
import { EN, PAT } from './en.js?v=31';

const leer = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };

// Agrega traducciones que se arman con datos de la base (por ejemplo, los tipos de encuentro).
export function agregarEN(m) { for (const [k, v] of Object.entries(m || {})) if (k && v && !(k in EN)) EN[k] = v; }

export const LANG = leer('idioma', 'es') === 'en' ? 'en' : 'es';
const HARVEST = (() => { try { return LANG === 'en' && (location.search.includes('i18n=faltan') || localStorage.getItem('i18n-faltan') === '1'); } catch (e) { return false; } })();
if (HARVEST) window.__faltan = new Set();

const SALTEAR = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const ATRS = ['placeholder', 'aria-label', 'title', 'alt'];
const tieneLetras = t => /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(t);

function traducirTexto(t) {
  const k = t.replace(/\s+/g, ' ').trim();
  if (!k || !tieneLetras(k)) return null;
  if (Object.prototype.hasOwnProperty.call(EN, k)) return EN[k];
  for (const [re, f] of PAT) { const m = k.match(re); if (m) return typeof f === 'function' ? f(...m.slice(1)) : k.replace(re, f); }
  if (HARVEST) window.__faltan.add(k);
  return null;
}
function enUsuario(n) {
  for (let e = n.nodeType === 1 ? n : n.parentElement; e; e = e.parentElement) {
    if (SALTEAR.has(e.tagName) || (e.dataset && e.dataset.notr !== undefined) || e.isContentEditable) return true;
  }
  return false;
}
export function traducir(root = document.body) {
  if (LANG !== 'en' || !root) return;
  const doc = root.ownerDocument || document;
  const w = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const nodos = []; for (let n = w.nextNode(); n; n = w.nextNode()) nodos.push(n);
  for (const n of nodos) {
    const v = n.nodeValue; if (!v || !tieneLetras(v) || enUsuario(n)) continue;
    const t = traducirTexto(v);
    if (t != null) { const pre = v.match(/^\s*/)[0], pos = v.match(/\s*$/)[0], nuevo = pre + t + pos; if (nuevo !== v) n.nodeValue = nuevo; }
  }
  const els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[aria-label],[title],[alt]') : [];
  for (const e of els) for (const a of ATRS) { const v = e.getAttribute(a); if (v && tieneLetras(v)) { const t = traducirTexto(v); if (t != null && t !== v) e.setAttribute(a, t); } }
  if (doc === document && document.title) { const t = traducirTexto(document.title); if (t != null && t !== document.title) document.title = t; }
}
// Para lo que no pasa por la pantalla (descargas, impresiones, textos copiados).
export function tr(texto) { if (LANG !== 'en' || texto == null) return texto; const t = traducirTexto(String(texto)); return t == null ? texto : t; }
export function trLineas(texto) { if (LANG !== 'en' || !texto) return texto; return String(texto).split('\n').map(l => { const m = l.match(/^(\s*(?:[-•]|\[[ x]\]|==)?\s*)(.*?)(\s*==)?$/); const t = m && m[2] ? traducirTexto(m[2]) : null; return t == null ? l : m[1] + t + (m[3] || ''); }).join('\n'); }
export function trHTML(html) {
  if (LANG !== 'en' || !html) return html;
  const d = new DOMParser().parseFromString(html, 'text/html'); traducir(d.documentElement);
  d.documentElement.lang = 'en';
  return (/^\s*<!DOCTYPE/i.test(html) ? '<!DOCTYPE html>' : '') + (/<html/i.test(html) ? d.documentElement.outerHTML : d.body.innerHTML);
}

// Selectores de idioma y tema (en la pantalla de ingreso y en el encabezado).
function aplicarTema(v) {
  const r = document.documentElement;
  if (v === 'light' || v === 'dark') r.dataset.theme = v; else delete r.dataset.theme;
}
export function instalarPrefs() {
  const tema = leer('tema', 'auto');
  aplicarTema(tema);
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-prefs]').forEach((cont, i) => {
    if (cont.dataset.listo) return; cont.dataset.listo = '1'; cont.dataset.notr = '';
    const id = 'pr' + i;
    cont.innerHTML = `<label class="sr" for="${id}i">${LANG === 'en' ? 'Language' : 'Idioma'}</label>
      <select id="${id}i" class="pref-sel" data-pref="idioma"><option value="es" lang="es" ${LANG === 'es' ? 'selected' : ''}>Español</option><option value="en" lang="en" ${LANG === 'en' ? 'selected' : ''}>English</option></select>
      <label class="sr" for="${id}t">${LANG === 'en' ? 'Theme' : 'Tema'}</label>
      <select id="${id}t" class="pref-sel" data-pref="tema" data-notr>
        <option value="light" ${tema === 'light' ? 'selected' : ''}>${LANG === 'en' ? '☀ Day' : '☀ Día'}</option>
        <option value="dark" ${tema === 'dark' ? 'selected' : ''}>${LANG === 'en' ? '☾ Night' : '☾ Noche'}</option>
        <option value="auto" ${tema !== 'light' && tema !== 'dark' ? 'selected' : ''}>${LANG === 'en' ? 'Automatic' : 'Automático'}</option></select>`;
  });
  document.addEventListener('change', e => {
    const s = e.target.closest && e.target.closest('[data-pref]'); if (!s) return;
    if (s.dataset.pref === 'tema') {
      guardar('tema', s.value); aplicarTema(s.value);
      document.querySelectorAll('[data-pref=tema]').forEach(x => { x.value = s.value; });
    } else if (s.dataset.pref === 'idioma' && s.value !== LANG) {
      guardar('idioma', s.value); location.reload();
    }
  });
  if (LANG === 'en') {
    traducir(document.body);
    let pend = 0;
    let seguidas = 0, ultima = 0;
    new MutationObserver(() => { if (pend) return; pend = 1; const ahora = Date.now(); seguidas = ahora - ultima < 50 ? seguidas + 1 : 0; ultima = ahora; if (seguidas > 50) { setTimeout(() => { pend = 0; seguidas = 0; traducir(document.body); }, 120); return; } queueMicrotask(() => { pend = 0; traducir(document.body); }); })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}
