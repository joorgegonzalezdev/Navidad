// Cartas a Santa — lógica del cliente (sin dependencias).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const LS_CODIGO = 'cartaSanta.codigo';
const LS_VISTO = 'cartaSanta.bienvenidaVista';
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

const ESTILOS = {
  clasico: { nombre: 'Navideño', saludo: 'Querido Santa:', firma: 'Con mucho cariño,' },
  grinch: { nombre: 'Grinch', saludo: 'Oye, Santa…', firma: 'Con un corazón tres tallas más grande,' },
  cascanueces: { nombre: 'Cascanueces', saludo: 'Estimadísimo Santa Claus:', firma: 'Con respeto y dulzura,' },
};

const estado = {
  codigo: ls.get(LS_CODIGO),
  mia: null,
  cartas: [],
  borrador: null, // { nombre, estilo, mensaje, deseos[] }
  editando: false,
};

// ---------- API ----------
// En GitHub Pages la página es estática y la API vive en Neon; en Neon o en local, misma URL.
const API_NEON = 'https://br-dawn-hat-benx61d5-cartas.compute.c-9.us-east-2.aws.neon.tech';
const API_BASE = /\.github\.io$/.test(location.hostname) ? API_NEON : '';

async function api(ruta, { metodo = 'GET', cuerpo, conCodigo = false, codigo } = {}) {
  const headers = {};
  if (cuerpo) headers['content-type'] = 'application/json';
  if (conCodigo) headers['x-carta-codigo'] = codigo ?? estado.codigo ?? '';
  const r = await fetch(API_BASE + ruta, { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.error || 'No se pudo conectar. Revisa tu internet.');
    e.status = r.status;
    throw e;
  }
  return data;
}

// ---------- Utilidades ----------
function el(tag, attrs = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat()) if (h != null) n.append(h);
  return n;
}
const svg = (marcado) => {
  const t = document.createElement('template');
  t.innerHTML = marcado.trim(); // solo marcado propio, nunca datos de usuarios
  return t.content.firstChild;
};

let avisoTimer;
function aviso(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('aviso--visible');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => a.classList.remove('aviso--visible'), 2600);
}

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    aviso('Código copiado');
  } catch {
    aviso(`Tu código: ${texto}`);
  }
}

function fechaCorta(iso) {
  try {
    return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });
  } catch { return ''; }
}

const reducirMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Enlaces ----------
// Acepta "amazon.com/x", "www.x.com" o "http(s)://..." y devuelve una URL segura, o '' si no parece link.
function normalizarLink(valor) {
  let s = String(valor ?? '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return ''; // javascript:, data:, etc.
    if (!/^[\w-]+(\.[\w-]+)+([/?#:]|$)/i.test(s)) return '';
    s = `https://${s}`;
  }
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch { return ''; }
}

const RE_URL = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)/gi;
function enlace(href, texto) {
  return el('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'carta__link', text: texto });
}
// Convierte en enlaces clicables las URLs dentro de un texto (sin usar innerHTML).
function conEnlaces(texto, { activos = true } = {}) {
  const partes = String(texto ?? '').split(RE_URL);
  return partes.map((p, i) => {
    if (i % 2 === 0) return p;
    const limpio = p.replace(/[.,;:!?)\]]+$/, '');
    const resto = p.slice(limpio.length);
    const href = normalizarLink(limpio);
    if (!href || !activos) return p;
    return [enlace(href, limpio), resto];
  }).flat().filter((x) => x !== '');
}

// ---------- Decoraciones por estilo (SVG propio) ----------
const DECOR = {
  clasico: `<svg viewBox="0 0 320 70" class="carta__adorno" aria-hidden="true">
    <path d="M0 18 Q40 40 80 18 T160 18 T240 18 T320 18" fill="none" stroke="#1f5b3a" stroke-width="6" stroke-linecap="round"/>
    <g>${[20, 60, 100, 140, 180, 220, 260, 300].map((x, i) => `<g transform="translate(${x} ${i % 2 ? 30 : 24})"><rect x="-4" y="-4" width="8" height="6" rx="1" fill="#c9a24a"/><circle r="9" cy="10" fill="${['#b3202a', '#c9a24a', '#2e7d4f', '#ffffff'][i % 4]}" stroke="#7d141b" stroke-width="${i % 4 === 3 ? 1.5 : 0}"/><circle r="3" cx="-3" cy="7" fill="#fff" opacity=".55"/></g>`).join('')}</g>
  </svg>`,
  grinch: `<svg viewBox="0 0 320 70" class="carta__adorno" aria-hidden="true">
    <path d="M10 50 C40 10, 70 60, 100 30 S150 0, 170 40 S230 70, 250 25 S300 10, 312 44" fill="none" stroke="#3d5a12" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/>
    <g transform="translate(160 34) rotate(-8)"><path d="M0 14 C-22 -4,-12 -22,0 -9 C12 -22,22 -4,0 14Z" fill="#d7263d" stroke="#5a0d17" stroke-width="2"/><path d="M-5 -5 l3 3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/></g>
    <g transform="translate(40 32) rotate(14)"><path d="M0 -16 L10 12 L-10 12Z" fill="#6aa121" stroke="#2f4a10" stroke-width="2"/><circle cy="-17" r="4" fill="#fff"/></g>
    <g transform="translate(282 30) rotate(-18)"><path d="M0 -16 L10 12 L-10 12Z" fill="#6aa121" stroke="#2f4a10" stroke-width="2"/><circle cy="-17" r="4" fill="#fff"/></g>
  </svg>`,
  cascanueces: `<svg viewBox="0 0 320 90" class="carta__adorno" aria-hidden="true">
    <g fill="none" stroke="#c9a24a" stroke-width="1.6"><path d="M20 45 H120 M200 45 H300"/><path d="M120 45 c10 -14 22 -14 26 0 M200 45 c-10 -14 -22 -14 -26 0"/><circle cx="20" cy="45" r="3" fill="#c9a24a"/><circle cx="300" cy="45" r="3" fill="#c9a24a"/></g>
    <g transform="translate(160 6)">
      <rect x="-11" y="0" width="22" height="20" rx="2" fill="#1c2340" stroke="#c9a24a" stroke-width="1.5"/>
      <path d="M-11 4 h22" stroke="#c9a24a" stroke-width="1.5"/><circle cy="10" r="2.4" fill="#c9a24a"/>
      <rect x="-9" y="20" width="18" height="16" rx="3" fill="#f3d9c1"/>
      <circle cx="-4" cy="26" r="1.6" fill="#1c2340"/><circle cx="4" cy="26" r="1.6" fill="#1c2340"/>
      <path d="M-7 31 h14" stroke="#fff" stroke-width="3"/><path d="M-5 33 h10" stroke="#7a1f2b" stroke-width="1.6"/>
      <path d="M-8 36 q8 14 16 0" fill="#fff"/>
      <rect x="-12" y="40" width="24" height="26" rx="3" fill="#7a1f2b" stroke="#c9a24a" stroke-width="1.2"/>
      <path d="M-12 50 h24 M-12 57 h24" stroke="#c9a24a" stroke-width="1.2"/><path d="M0 40 v26" stroke="#c9a24a" stroke-width="1"/>
      <rect x="-10" y="66" width="8" height="18" fill="#1c2340"/><rect x="2" y="66" width="8" height="18" fill="#1c2340"/>
    </g>
  </svg>`,
};

function capaNieve(cantidad = 18) {
  const capa = el('div', { class: 'carta__nieve', 'aria-hidden': 'true' });
  if (reducirMovimiento) return capa;
  for (let i = 0; i < cantidad; i++) {
    const c = el('span', { text: i % 3 ? '❄' : '•' });
    c.style.left = `${Math.random() * 100}%`;
    c.style.fontSize = `${8 + Math.random() * 12}px`;
    c.style.animationDuration = `${6 + Math.random() * 8}s`;
    c.style.animationDelay = `${-Math.random() * 12}s`;
    c.style.setProperty('--deriva', `${(Math.random() - 0.5) * 60}px`);
    capa.append(c);
  }
  return capa;
}

// ---------- Render de una carta ----------
function renderCarta(c, { compacta = false } = {}) {
  const est = ESTILOS[c.estilo] ? c.estilo : 'clasico';
  const meta = ESTILOS[est];
  const deseos = Array.isArray(c.deseos) ? c.deseos : [];
  const lista = compacta ? deseos.slice(0, 3) : deseos;

  const carta = el('article', { class: `carta carta--${est}${compacta ? ' carta--compacta' : ''}` });
  if (est === 'clasico') carta.append(capaNieve(compacta ? 10 : 22));
  carta.append(svg(DECOR[est]));

  const cuerpo = el('div', { class: 'carta__cuerpo' });
  if (compacta) {
    cuerpo.append(el('h3', { class: 'carta__nombre', text: c.nombre || 'Sin nombre' }));
  } else {
    cuerpo.append(el('p', { class: 'carta__saludo', text: meta.saludo }));
    if (c.mensaje) cuerpo.append(el('p', { class: 'carta__mensaje' }, conEnlaces(c.mensaje)));
  }

  cuerpo.append(el('p', { class: 'carta__subtitulo', text: compacta ? 'Quiere…' : 'Mi lista de deseos' }));
  if (lista.length) {
    const ul = el('ol', { class: 'carta__deseos' });
    for (const d of lista) {
      const li = el('li', { class: d.favorito ? 'es-favorito' : null });
      if (d.favorito) li.append(el('span', { class: 'estrella', 'aria-label': 'Favorito', text: '★' }));
      // En la vista compacta la tarjeta entera es un botón: ahí no se anidan enlaces.
      li.append(el('span', {}, conEnlaces(d.texto, { activos: !compacta })));
      const href = normalizarLink(d.link);
      const yaEnTexto = href && String(d.texto).includes(String(d.link).trim().replace(/^https?:\/\//i, ''));
      if (href && !yaEnTexto) {
        li.append(' ', compacta
          ? el('span', { class: 'carta__link-marca', 'aria-label': 'Tiene enlace', text: '🔗' })
          : enlace(href, 'Ver enlace ↗'));
      }
      ul.append(li);
    }
    cuerpo.append(ul);
    if (compacta && deseos.length > 3) cuerpo.append(el('p', { class: 'carta__mas', text: `y ${deseos.length - 3} deseo${deseos.length - 3 === 1 ? '' : 's'} más` }));
  } else {
    cuerpo.append(el('p', { class: 'carta__vacia', text: 'Todavía no hay deseos en la lista.' }));
  }

  if (!compacta) {
    cuerpo.append(
      el('p', { class: 'carta__firma' }, el('span', { text: meta.firma }), el('strong', { text: c.nombre || 'Tu nombre' })),
    );
    if (c.actualizada) cuerpo.append(el('p', { class: 'carta__fecha', text: `Actualizada el ${fechaCorta(c.actualizada)}` }));
  } else {
    cuerpo.append(el('span', { class: 'carta__estilo-tag', text: meta.nombre }));
  }
  carta.append(cuerpo);
  return carta;
}

// ---------- Pestañas ----------
function mostrarPestana(cual) {
  for (const [tab, panel] of [['#tab-mia', '#vista-mia'], ['#tab-familia', '#vista-familia']]) {
    const activa = tab === `#tab-${cual}`;
    $(tab).setAttribute('aria-selected', String(activa));
    $(panel).hidden = !activa;
  }
  if (cual === 'familia') cargarCartas();
}

// ---------- Mi carta ----------
function pintarMia() {
  const editor = $('#editor');
  $('#miVacia').hidden = !!estado.mia || estado.editando;
  $('#miCarta').hidden = !estado.mia || estado.editando;
  editor.hidden = !estado.editando;
  if (estado.mia && !estado.editando) {
    $('#miCodigo').textContent = estado.codigo || '';
    $('#miCartaVista').replaceChildren(renderCarta(estado.mia));
  }
  const saludo = $('#saludo');
  saludo.hidden = !estado.mia;
  if (estado.mia) saludo.textContent = `Hola, ${estado.mia.nombre} 👋`;
}

async function cargarMia() {
  if (!estado.codigo) { estado.mia = null; return; }
  try {
    const { carta } = await api('/api/mia', { conCodigo: true });
    estado.mia = carta;
  } catch (e) {
    if (e.status === 404) { ls.del(LS_CODIGO); estado.codigo = null; estado.mia = null; }
  }
}

// ---------- Editor ----------
function abrirEditor() {
  const base = estado.mia || { nombre: '', estilo: 'clasico', mensaje: '', deseos: [] };
  estado.borrador = { ...base, deseos: (base.deseos || []).map((d) => ({ ...d })) };
  estado.editando = true;
  $('#editorTitulo').textContent = estado.mia ? 'Editar mi carta' : 'Escribe tu carta';
  $('#btnGuardar').textContent = estado.mia ? 'Guardar cambios' : 'Guardar carta';
  $('#fNombre').value = estado.borrador.nombre;
  $('#fMensaje').value = estado.borrador.mensaje;
  const radio = $(`input[name="estilo"][value="${estado.borrador.estilo}"]`);
  if (radio) radio.checked = true;
  $('#editorError').hidden = true;
  mostrarPestana('mia');
  pintarMia();
  pintarDeseosEditor();
  pintarVistaPrevia();
  $('#fNombre').focus({ preventScroll: true });
  $('#editor').scrollIntoView({ behavior: reducirMovimiento ? 'auto' : 'smooth', block: 'start' });
}

function cerrarEditor() {
  estado.editando = false;
  estado.borrador = null;
  pintarMia();
}

function pintarDeseosEditor() {
  const ul = $('#deseosEditor');
  const items = estado.borrador.deseos.map((d, i) => {
    const li = el('li', { class: 'deseo-item' });
    const fav = el('button', {
      type: 'button', class: `deseo-item__fav${d.favorito ? ' activo' : ''}`,
      'aria-pressed': String(!!d.favorito), 'aria-label': `Marcar "${d.texto}" como favorito`, 'data-i': i, 'data-accion': 'fav', text: '★',
    });
    const texto = el('input', { class: 'deseo-item__texto', value: d.texto, maxlength: 120, 'aria-label': 'Deseo', 'data-i': i, 'data-campo': 'texto' });
    const link = el('input', { class: 'deseo-item__link', value: d.link || '', placeholder: 'Link (opcional)', inputmode: 'url', 'aria-label': 'Link del deseo', 'data-i': i, 'data-campo': 'link' });
    const quitar = el('button', { type: 'button', class: 'deseo-item__quitar', 'aria-label': `Quitar "${d.texto}"`, 'data-i': i, 'data-accion': 'quitar', text: '×' });
    li.append(fav, el('div', { class: 'deseo-item__campos' }, texto, link), quitar);
    return li;
  });
  ul.replaceChildren(...items);
}

function pintarVistaPrevia() {
  if (!estado.borrador) return;
  $('#vistaPrevia').replaceChildren(renderCarta({ ...estado.borrador, actualizada: null }));
}

function agregarDeseo() {
  const input = $('#fDeseo');
  const texto = input.value.trim();
  if (!texto) { input.focus(); return; }
  if (estado.borrador.deseos.length >= 30) { aviso('Máximo 30 deseos'); return; }
  estado.borrador.deseos.push({ texto, link: '', favorito: false });
  input.value = '';
  pintarDeseosEditor();
  pintarVistaPrevia();
  input.focus();
}

function mostrarError(id, texto) {
  const p = $(id);
  p.textContent = texto;
  p.hidden = !texto;
}

async function guardar(ev) {
  ev.preventDefault();
  const b = estado.borrador;
  b.nombre = $('#fNombre').value.trim();
  b.mensaje = $('#fMensaje').value;
  if (!b.nombre) { mostrarError('#editorError', 'Escribe tu nombre para que Santa sepa de quién es.'); $('#fNombre').focus(); return; }
  const pendiente = $('#fDeseo').value.trim();
  if (pendiente) { agregarDeseo(); }
  const malo = b.deseos.find((d) => d.link?.trim() && !normalizarLink(d.link));
  if (malo) {
    mostrarError('#editorError', `El link de "${malo.texto}" no parece válido. Pega la dirección completa, ej. amazon.com.mx/...`); return;
  }
  for (const d of b.deseos) d.link = normalizarLink(d.link);
  const btn = $('#btnGuardar');
  btn.disabled = true;
  btn.textContent = 'Guardando…';
  mostrarError('#editorError', '');
  const cuerpo = { nombre: b.nombre, estilo: b.estilo, mensaje: b.mensaje, deseos: b.deseos };
  try {
    if (estado.mia) {
      const { carta } = await api('/api/mia', { metodo: 'PUT', cuerpo, conCodigo: true });
      estado.mia = carta;
      cerrarEditor();
      aviso('Carta guardada ✨');
    } else {
      const { carta, codigo } = await api('/api/cartas', { metodo: 'POST', cuerpo });
      estado.mia = carta;
      estado.codigo = codigo;
      ls.set(LS_CODIGO, codigo);
      ls.set(LS_VISTO, '1');
      cerrarEditor();
      $('#codigoNuevo').textContent = codigo;
      $('#dlgCodigo').showModal();
    }
    cargarCartas();
  } catch (e) {
    mostrarError('#editorError', e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = estado.mia ? 'Guardar cambios' : 'Guardar carta';
  }
}

// ---------- Familia ----------
let cargandoFamilia = false;
async function cargarCartas() {
  if (cargandoFamilia) return;
  cargandoFamilia = true;
  const grid = $('#familiaGrid');
  if (!estado.cartas.length) grid.setAttribute('aria-busy', 'true');
  try {
    const { cartas } = await api('/api/cartas');
    estado.cartas = cartas;
    pintarFamilia();
  } catch (e) {
    if (!estado.cartas.length) {
      grid.replaceChildren(el('p', { class: 'error', text: e.message }));
    }
  } finally {
    grid.removeAttribute('aria-busy');
    cargandoFamilia = false;
  }
}

function pintarFamilia() {
  const otras = estado.cartas.filter((c) => c.id !== estado.mia?.id);
  $('#contadorFamilia').textContent = otras.length ? String(otras.length) : '';
  $('#familiaVacia').hidden = otras.length > 0;
  const grid = $('#familiaGrid');
  grid.replaceChildren(...otras.map((c) => {
    const btn = el('button', { class: 'familia-item', 'data-id': c.id, 'aria-label': `Leer la carta de ${c.nombre}` });
    btn.append(renderCarta(c, { compacta: true }));
    return btn;
  }));
}

function leerCarta(id) {
  const c = estado.cartas.find((x) => x.id === id);
  if (!c) return;
  $('#leerContenido').replaceChildren(renderCarta(c));
  $('#dlgLeer').showModal();
}

// ---------- Recuperar ----------
async function recuperar(ev) {
  ev.preventDefault();
  const codigo = $('#fCodigo').value.trim().toUpperCase();
  if (!codigo) { mostrarError('#recuperarError', 'Escribe tu código.'); return; }
  try {
    const { carta } = await api('/api/mia', { conCodigo: true, codigo });
    estado.codigo = codigo;
    estado.mia = carta;
    ls.set(LS_CODIGO, codigo);
    ls.set(LS_VISTO, '1');
    $('#dlgRecuperar').close();
    mostrarPestana('mia');
    pintarMia();
    pintarFamilia();
    aviso(`¡Hola de nuevo, ${carta.nombre}!`);
  } catch (e) {
    mostrarError('#recuperarError', e.message);
  }
}

function abrirRecuperar() {
  $('#fCodigo').value = '';
  mostrarError('#recuperarError', '');
  $('#dlgRecuperar').showModal();
}

// ---------- Eliminar ----------
async function eliminar() {
  try {
    await api('/api/mia', { metodo: 'DELETE', conCodigo: true });
    ls.del(LS_CODIGO);
    estado.codigo = null;
    estado.mia = null;
    $('#dlgEliminar').close();
    pintarMia();
    cargarCartas();
    aviso('Tu carta fue eliminada');
  } catch (e) {
    $('#dlgEliminar').close();
    aviso(e.message);
  }
}

// ---------- Eventos ----------
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-accion]');
  const item = ev.target.closest('.familia-item');
  if (item && !b) { leerCarta(item.dataset.id); return; }
  if (!b) {
    // Click en el fondo de un diálogo lo cierra
    if (ev.target instanceof HTMLDialogElement) ev.target.close();
    return;
  }
  const accion = b.dataset.accion;
  switch (accion) {
    case 'nueva': case 'editar': abrirEditor(); break;
    case 'cancelar': cerrarEditor(); break;
    case 'recuperar': abrirRecuperar(); break;
    case 'eliminar': $('#dlgEliminar').showModal(); break;
    case 'confirmar-eliminar': eliminar(); break;
    case 'copiar': copiar(estado.codigo || ''); break;
    case 'cerrar-dialogo': b.closest('dialog')?.close(); break;
    case 'agregar-deseo': agregarDeseo(); break;
    case 'fav': {
      const d = estado.borrador.deseos[+b.dataset.i];
      d.favorito = !d.favorito;
      pintarDeseosEditor(); pintarVistaPrevia(); break;
    }
    case 'quitar': {
      estado.borrador.deseos.splice(+b.dataset.i, 1);
      pintarDeseosEditor(); pintarVistaPrevia(); break;
    }
    case 'bienvenida-si': ls.set(LS_VISTO, '1'); $('#dlgBienvenida').close(); abrirEditor(); break;
    case 'bienvenida-no': ls.set(LS_VISTO, '1'); $('#dlgBienvenida').close(); mostrarPestana('familia'); break;
    case 'bienvenida-recuperar': ls.set(LS_VISTO, '1'); $('#dlgBienvenida').close(); abrirRecuperar(); break;
  }
});

$('#tab-mia').addEventListener('click', () => mostrarPestana('mia'));
$('#tab-familia').addEventListener('click', () => mostrarPestana('familia'));
$('.pestanas').addEventListener('keydown', (ev) => {
  if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
  const siguiente = $('#tab-mia').getAttribute('aria-selected') === 'true' ? 'familia' : 'mia';
  mostrarPestana(siguiente);
  $(`#tab-${siguiente}`).focus();
});

$('#editor').addEventListener('submit', guardar);
$('#formRecuperar').addEventListener('submit', recuperar);
$('#fDeseo').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); agregarDeseo(); } });
$('#fNombre').addEventListener('input', (ev) => { estado.borrador.nombre = ev.target.value; pintarVistaPrevia(); });
$('#fMensaje').addEventListener('input', (ev) => { estado.borrador.mensaje = ev.target.value; pintarVistaPrevia(); });
$('#selectorEstilo').addEventListener('change', (ev) => { estado.borrador.estilo = ev.target.value; pintarVistaPrevia(); });
$('#deseosEditor').addEventListener('input', (ev) => {
  const i = ev.target.dataset.i;
  const campo = ev.target.dataset.campo;
  if (i == null || !campo) return;
  estado.borrador.deseos[+i][campo] = ev.target.value;
  pintarVistaPrevia();
});

// Refresca las cartas de la familia de vez en cuando y al volver a la pestaña.
document.addEventListener('visibilitychange', () => { if (!document.hidden) cargarCartas(); });
setInterval(() => { if (!document.hidden) cargarCartas(); }, 30000);

// ---------- Inicio ----------
function cuentaRegresiva() {
  const hoy = new Date();
  const anio = hoy.getMonth() === 11 && hoy.getDate() > 25 ? hoy.getFullYear() + 1 : hoy.getFullYear();
  const navidad = new Date(anio, 11, 25);
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dias = Math.round((navidad - inicio) / 86400000);
  $('#anio').textContent = String(anio);
  $('#cuentaRegresiva').textContent =
    dias === 0 ? '¡Hoy es Navidad! 🎄' : dias === 1 ? '¡Mañana es Navidad!' : `Faltan ${dias} días para Navidad`;
}

function nieveFondo() {
  if (reducirMovimiento) return;
  const capa = $('.nieve-fondo');
  for (let i = 0; i < 40; i++) {
    const c = el('span');
    c.style.left = `${Math.random() * 100}%`;
    const t = 2 + Math.random() * 4;
    c.style.width = c.style.height = `${t}px`;
    c.style.animationDuration = `${10 + Math.random() * 14}s`;
    c.style.animationDelay = `${-Math.random() * 20}s`;
    c.style.opacity = String(0.35 + Math.random() * 0.5);
    capa.append(c);
  }
}

(async function iniciar() {
  cuentaRegresiva();
  nieveFondo();
  await cargarMia();
  pintarMia();
  cargarCartas();
  if (!estado.mia && !ls.get(LS_VISTO)) $('#dlgBienvenida').showModal();
})();
